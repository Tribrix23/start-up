package main

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	_ "embed"
	"encoding/hex"
	"errors"
	"fmt"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"go.mongodb.org/mongo-driver/v2/mongo/options"
	"go.mongodb.org/mongo-driver/v2/mongo/readpref"
	"net"
	"net/netip"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

type databaseInput struct {
	Name     string `json:"name"`
	Adapter  string `json:"adapter"`
	Region   string `json:"region"`
	Mode     string `json:"mode"`
	URI      string `json:"uri"`
	Host     string `json:"host"`
	Port     int    `json:"port"`
	Database string `json:"database"`
	Username string `json:"username"`
	Password string `json:"password"`
	TLS      bool   `json:"tls"`
}
type databaseTarget struct {
	URI, Host, Database string
	Mongo               bool
}

//go:embed certs/supabase-root-2021.pem
var supabaseRootCA []byte

func isSupabaseDatabaseHost(host string) bool {
	host = strings.ToLower(strings.TrimSuffix(host, "."))
	return (strings.HasPrefix(host, "db.") && strings.HasSuffix(host, ".supabase.co")) || strings.HasSuffix(host, ".pooler.supabase.com")
}

func parseDatabaseInput(v databaseInput) (databaseTarget, error) {
	bad := errors.New("Enter valid connection details with TLS verification enabled.")
	if !allowed(v.Adapter, "postgres", "neon", "supabase", "mongo") || !v.TLS || len(v.URI) > 4096 || len(v.Name) < 1 || len(v.Name) > 63 || len(v.Region) > 80 {
		return databaseTarget{}, bad
	}
	raw := v.URI
	if v.Mode == "parameters" {
		if strings.ContainsAny(v.Host, "/\\@,?# \r\n\x00") || v.Host == "" || v.Port < 1 || v.Port > 65535 || len(v.Database) > 128 || len(v.Username) > 128 || len(v.Password) > 4096 {
			return databaseTarget{}, bad
		}
		scheme := "postgresql"
		if v.Adapter == "mongo" {
			scheme = "mongodb"
		}
		u := url.URL{Scheme: scheme, Host: net.JoinHostPort(v.Host, strconv.Itoa(v.Port)), Path: "/" + v.Database, User: url.UserPassword(v.Username, v.Password)}
		raw = u.String()
	} else if v.Mode != "uri" {
		return databaseTarget{}, bad
	}
	if strings.ContainsAny(raw, "\r\n\x00") {
		return databaseTarget{}, bad
	}
	u, e := url.Parse(raw)
	if e != nil || u.Host == "" || u.User == nil || u.Fragment != "" {
		return databaseTarget{}, bad
	}
	password, ok := u.User.Password()
	if !ok || password == "" || u.User.Username() == "" {
		return databaseTarget{}, bad
	}
	mongoDB := v.Adapter == "mongo"
	if mongoDB {
		if !allowed(u.Scheme, "mongodb", "mongodb+srv") {
			return databaseTarget{}, bad
		}
	} else if !allowed(u.Scheme, "postgres", "postgresql") {
		return databaseTarget{}, bad
	}
	q, e := url.ParseQuery(u.RawQuery)
	if e != nil {
		return databaseTarget{}, bad
	}
	for key, values := range q {
		if len(values) != 1 {
			return databaseTarget{}, bad
		}
		if mongoDB {
			if !allowed(key, "authSource", "replicaSet", "retryWrites", "w", "readPreference", "directConnection", "tls", "ssl", "tlsInsecure", "tlsAllowInvalidCertificates", "tlsAllowInvalidHostnames") {
				return databaseTarget{}, errors.New("Unsupported MongoDB URI option. File, proxy and insecure TLS options are not accepted.")
			}
			if (key == "tls" || key == "ssl") && values[0] != "true" {
				return databaseTarget{}, bad
			}
			if strings.HasPrefix(key, "tls") && key != "tls" {
				return databaseTarget{}, bad
			}
		} else if !allowed(key, "sslmode", "application_name", "channel_binding") {
			return databaseTarget{}, errors.New("Unsupported PostgreSQL URI option. Host overrides and server-side file paths are not accepted.")
		}
	}
	if !mongoDB {
		if strings.Contains(u.Host, ",") || u.Hostname() == "" {
			return databaseTarget{}, bad
		}
		if mode := q.Get("sslmode"); mode != "" && !allowed(mode, "require", "verify-ca", "verify-full") {
			return databaseTarget{}, bad
		}
		q.Set("sslmode", "verify-full")
		if q.Get("application_name") == "" {
			q.Set("application_name", "pollybase-verification")
		}
	} else {
		q.Set("tls", "true")
	}
	db := strings.TrimPrefix(u.Path, "/")
	if db == "" || len(db) > 128 || strings.ContainsAny(db, "\r\n\x00") {
		return databaseTarget{}, errors.New("Specify the database name in the connection URI.")
	}
	u.RawQuery = q.Encode()
	return databaseTarget{u.String(), u.Host, db, mongoDB}, nil
}

var databaseKeyOnce sync.Once
var databaseKey []byte
var databaseKeyError error

func credentialKey() ([]byte, error) {
	databaseKeyOnce.Do(func() {
		value := os.Getenv("DATABASE_ENCRYPTION_KEY")
		if value != "" {
			databaseKey, databaseKeyError = hex.DecodeString(value)
			if len(databaseKey) != 32 {
				databaseKeyError = errors.New("DATABASE_ENCRYPTION_KEY must contain 32 bytes in hex")
			}
			return
		}
		if os.Getenv("GO_ENV") == "production" || os.Getenv("NODE_ENV") == "production" {
			databaseKeyError = errors.New("DATABASE_ENCRYPTION_KEY required in production")
			return
		}
		directory := ".codex"
		if working, e := os.Getwd(); e == nil && filepath.Base(working) == "backend" {
			if _, e := os.Stat(filepath.Join(working, "go.mod")); e == nil {
				directory = filepath.Join("..", ".codex")
			}
		}
		if e := os.MkdirAll(directory, 0700); e != nil {
			databaseKeyError = e
			return
		}
		path := filepath.Join(directory, "database-key")
		f, e := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
		if e == nil {
			value := make([]byte, 32)
			_, e = rand.Read(value)
			if e == nil {
				_, e = f.Write(value)
			}
			closeError := f.Close()
			if e == nil {
				e = closeError
			}
			if e != nil {
				databaseKeyError = e
				return
			}
		} else if !os.IsExist(e) {
			databaseKeyError = e
			return
		}
		databaseKey, databaseKeyError = os.ReadFile(path)
		if len(databaseKey) != 32 {
			databaseKeyError = errors.New("Invalid database encryption key file")
		}
	})
	return databaseKey, databaseKeyError
}
func sealDatabase(value, cid string) ([]byte, error) {
	key, e := credentialKey()
	if e != nil {
		return nil, e
	}
	block, e := aes.NewCipher(key)
	if e != nil {
		return nil, e
	}
	gcm, e := cipher.NewGCM(block)
	if e != nil {
		return nil, e
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, e = rand.Read(nonce); e != nil {
		return nil, e
	}
	return gcm.Seal(nonce, nonce, []byte(value), []byte("database-credentials-v1:"+cid)), nil
}
func unsealDatabase(value []byte, cid string) (string, error) {
	key, e := credentialKey()
	if e != nil {
		return "", e
	}
	block, e := aes.NewCipher(key)
	if e != nil {
		return "", e
	}
	gcm, e := cipher.NewGCM(block)
	if e != nil {
		return "", e
	}
	if len(value) < gcm.NonceSize()+gcm.Overhead() {
		return "", errors.New("Invalid encrypted credential")
	}
	plain, e := gcm.Open(nil, value[:gcm.NonceSize()], value[gcm.NonceSize():], []byte("database-credentials-v1:"+cid))
	return string(plain), e
}
func permittedDatabaseIP(ip netip.Addr) bool {
	ip = ip.Unmap()
	if !ip.IsValid() || ip.IsUnspecified() || ip.IsMulticast() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() {
		return false
	}
	for _, value := range strings.Split(os.Getenv("DATABASE_ALLOWED_CIDRS"), ",") {
		if prefix, e := netip.ParsePrefix(strings.TrimSpace(value)); e == nil && prefix.Contains(ip) {
			return true
		}
	}
	blocked := []string{"0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12", "192.168.0.0/16", "192.0.0.0/24", "192.0.2.0/24", "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "224.0.0.0/3", "::/96", "::1/128", "fc00::/7", "fe80::/10", "2001:db8::/32", "2002::/16", "64:ff9b::/96"}
	for _, value := range blocked {
		if netip.MustParsePrefix(value).Contains(ip) {
			return false
		}
	}
	return ip.IsGlobalUnicast()
}

type safeDatabaseDialer struct{}

var errDatabaseNetworkPolicy = errors.New("Database target is outside the server network policy")

func (safeDatabaseDialer) DialContext(ctx context.Context, network, address string) (net.Conn, error) {
	if network != "tcp" && network != "tcp4" && network != "tcp6" {
		return nil, errors.New("Only TCP database endpoints are allowed")
	}
	host, port, e := net.SplitHostPort(address)
	if e != nil {
		return nil, errors.New("Invalid database host")
	}
	addresses, e := net.DefaultResolver.LookupNetIP(ctx, "ip", host)
	if e != nil {
		return nil, fmt.Errorf("Database hostname could not be resolved: %w", e)
	}
	if len(addresses) == 0 {
		return nil, errors.New("Database hostname could not be resolved")
	}
	for _, ip := range addresses {
		if !permittedDatabaseIP(ip) {
			return nil, errDatabaseNetworkPolicy
		}
	}
	dialer := net.Dialer{Timeout: 5 * time.Second}
	var lastError error
	for _, ip := range addresses {
		connection, e := dialer.DialContext(ctx, "tcp", net.JoinHostPort(ip.String(), port))
		if e == nil {
			return connection, nil
		}
		lastError = e
	}
	return nil, fmt.Errorf("Database endpoint is unreachable: %w", lastError)
}

// Return only fixed messages. Driver errors can contain credentials and server-supplied text.
func postgresConnectionError(cause error, host string) error {
	var postgresError *pgconn.PgError
	var certificateError *tls.CertificateVerificationError
	var dnsError *net.DNSError
	var networkError *net.OpError
	switch {
	case errors.Is(cause, errDatabaseNetworkPolicy):
		return errors.New("This database address is blocked by the server network policy. Ask your administrator to allow the database network.")
	case errors.As(cause, &postgresError):
		switch postgresError.Code {
		case "28P01", "28000":
			return errors.New("Database authentication failed. Check the database username and password, rather than your provider account password. For a pooler connection, copy its complete username from the provider's Connect panel.")
		case "3D000":
			return errors.New("The database name does not exist. Check the database name in your connection details.")
		case "53300":
			return errors.New("The database has reached its connection limit. Close unused connections or use the provider's connection pooler, then retry.")
		default:
			return errors.New("The database server rejected the connection. Check the database user permissions and provider connection settings.")
		}
	case errors.As(cause, &certificateError):
		return errors.New("The database TLS certificate could not be verified. Check that the hostname matches the provider's connection details. If it does, contact support.")
	case errors.As(cause, &dnsError):
		return errors.New("The database hostname could not be resolved. Copy the hostname from the provider's Connect panel and check that the project is active.")
	case errors.As(cause, &networkError), errors.Is(cause, context.DeadlineExceeded):
		if strings.HasPrefix(host, "db.") && strings.HasSuffix(host, ".supabase.co") {
			return errors.New("The Supabase direct endpoint could not be reached. Direct connections require IPv6 unless the project has the IPv4 add-on. On an IPv4-only network, copy the Session pooler connection string from Supabase's Connect panel and retry.")
		}
		return errors.New("The database endpoint could not be reached. Check the hostname, port, provider network restrictions, and the backend's outbound network access.")
	default:
		return errors.New("Could not establish a verified PostgreSQL connection. Check the provider's connection settings and TLS certificate requirements.")
	}
}
func databaseTLSConfig(host string) (*tls.Config, error) {
	config := &tls.Config{MinVersion: tls.VersionTLS12, ServerName: host}
	// Provider roots are maintained by the backend, never learned from the peer.
	// Keep the additional Supabase trust anchor scoped to Supabase's database hosts.
	if isSupabaseDatabaseHost(host) {
		roots, e := x509.SystemCertPool()
		if e != nil {
			roots = x509.NewCertPool()
		}
		if !roots.AppendCertsFromPEM(supabaseRootCA) {
			return nil, errors.New("Database provider certificate configuration unavailable")
		}
		config.RootCAs = roots
	}
	if path := os.Getenv("DATABASE_CA_FILE"); path != "" {
		pem, e := os.ReadFile(path)
		if e != nil {
			return nil, errors.New("Database CA certificate configuration unavailable")
		}
		roots := config.RootCAs
		if roots == nil {
			roots, e = x509.SystemCertPool()
			if e != nil {
				roots = x509.NewCertPool()
			}
		}
		if !roots.AppendCertsFromPEM(pem) {
			return nil, errors.New("Database CA certificate configuration invalid")
		}
		config.RootCAs = roots
	}
	return config, nil
}
func probeDatabase(ctx context.Context, target databaseTarget, telemetry ...*databaseTelemetry) (string, int64, *int64, error) {
	ctx, cancel := context.WithTimeout(ctx, 8*time.Second)
	defer cancel()
	start := time.Now()
	dialer := safeDatabaseDialer{}
	if target.Mongo {
		tlsConfig, e := databaseTLSConfig("")
		if e != nil {
			return "", 0, nil, e
		}
		opts := options.Client().ApplyURI(target.URI).SetDialer(dialer).SetTLSConfig(tlsConfig).SetMaxPoolSize(1).SetMinPoolSize(0).SetServerSelectionTimeout(7 * time.Second).SetConnectTimeout(5 * time.Second)
		client, e := mongo.Connect(opts)
		if e != nil {
			return "", 0, nil, errors.New("MongoDB connection configuration is invalid")
		}
		defer func() {
			cleanup, cancel := context.WithTimeout(context.Background(), time.Second)
			defer cancel()
			_ = client.Disconnect(cleanup)
		}()
		if e = client.Ping(ctx, readpref.Primary()); e != nil {
			return "", 0, nil, errors.New("Could not authenticate and verify the MongoDB server. Check credentials, network policy, and trusted TLS certificates.")
		}
		latency := time.Since(start).Milliseconds()
		var stats struct {
			TotalSize *int64 `bson:"totalSize"`
		}
		statsContext, done := context.WithTimeout(ctx, 2*time.Second)
		defer done()
		if e := client.Database(target.Database).RunCommand(statsContext, bson.D{{Key: "dbStats", Value: 1}, {Key: "scale", Value: 1}}).Decode(&stats); e == nil && stats.TotalSize != nil && *stats.TotalSize >= 0 {
			return "MongoDB", latency, stats.TotalSize, nil
		}
		return "MongoDB", latency, nil, nil
	}
	config, e := pgx.ParseConfig(target.URI)
	if e != nil {
		return "", 0, nil, errors.New("PostgreSQL connection configuration is invalid")
	}
	config.TLSConfig, e = databaseTLSConfig(config.Host)
	if e != nil {
		return "", 0, nil, e
	}
	config.Fallbacks = nil
	config.DialFunc = dialer.DialContext
	config.LookupFunc = func(ctx context.Context, host string) ([]string, error) { return []string{host}, nil }
	config.ConnectTimeout = 5 * time.Second
	connection, e := pgx.ConnectConfig(ctx, config)
	if e != nil {
		return "", 0, nil, postgresConnectionError(e, config.Host)
	}
	defer func() {
		cleanup, cancel := context.WithTimeout(context.Background(), time.Second)
		defer cancel()
		_ = connection.Close(cleanup)
	}()
	if e = connection.Ping(ctx); e != nil {
		return "", 0, nil, errors.New("PostgreSQL verification failed")
	}
	version := fmt.Sprintf("PostgreSQL %s", connection.PgConn().ParameterStatus("server_version"))
	latency := time.Since(start).Milliseconds()
	statsContext, done := context.WithTimeout(ctx, 2*time.Second)
	defer done()
	var size int64
	var storage *int64
	if e := connection.QueryRow(statsContext, "SELECT pg_database_size(current_database())", pgx.QueryExecModeSimpleProtocol).Scan(&size); e == nil && size >= 0 {
		storage = &size
	}
	if len(telemetry) > 0 && telemetry[0] != nil {
		collectPostgresTelemetry(ctx, connection, telemetry[0])
	}
	return version, latency, storage, nil
}
