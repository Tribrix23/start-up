package main

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/hex"
	"encoding/json"
	"encoding/pem"
	"github.com/jackc/pgx/v5/pgproto3"
	"github.com/jackc/pgx/v5/pgxpool"
	"io"
	"math/big"
	"net"
	"net/http/httptest"
	"net/netip"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestDatabaseInputSecurity(t *testing.T) {
	v := databaseInput{Name: "test", Adapter: "postgres", Mode: "uri", TLS: true, URI: "postgresql://user:fixture@db.example.invalid/db?sslmode=require"}
	target, e := parseDatabaseInput(v)
	if e != nil || !strings.Contains(target.URI, "sslmode=verify-full") {
		t.Fatal("TLS was not enforced")
	}
	for _, uri := range []string{"postgresql://u:p@db.example/db?servicefile=/private", "postgresql://u:p@db.example/db?sslmode=disable", "postgresql://u:p@db.example/db?host=127.0.0.1", "postgresql://u:p@db.example/db?sslrootcert=/private"} {
		v.URI = uri
		if _, e := parseDatabaseInput(v); e == nil {
			t.Fatal("unsafe URI accepted")
		}
	}
	v.Adapter = "mongo"
	v.URI = "mongodb+srv://user:fixture@cluster.example.invalid/db?tls=false"
	if _, e := parseDatabaseInput(v); e == nil {
		t.Fatal("insecure Mongo URI accepted")
	}
	t.Setenv("DATABASE_ALLOWED_CIDRS", "")
	for _, ip := range []string{"127.0.0.1", "10.0.0.1", "169.254.169.254", "::1", "::ffff:127.0.0.1", "fc00::1", "100.64.0.1"} {
		if permittedDatabaseIP(netip.MustParseAddr(ip)) {
			t.Fatal("private or metadata IP accepted", ip)
		}
	}
	if !permittedDatabaseIP(netip.MustParseAddr("8.8.8.8")) {
		t.Fatal("public IP rejected")
	}
	t.Setenv("DATABASE_ALLOWED_CIDRS", "10.20.0.0/16")
	if !permittedDatabaseIP(netip.MustParseAddr("10.20.1.2")) || permittedDatabaseIP(netip.MustParseAddr("10.21.1.2")) {
		t.Fatal("operator network allowlist invalid")
	}
}
func startPostgresTLSFixture(t *testing.T, storageDenied ...bool) (string, string) {
	t.Helper()
	public, private, e := ed25519.GenerateKey(rand.Reader)
	if e != nil {
		t.Fatal(e)
	}
	certificate := &x509.Certificate{SerialNumber: big.NewInt(1), Subject: pkix.Name{CommonName: "Fixture DB"}, NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().Add(time.Hour), IsCA: true, BasicConstraintsValid: true, KeyUsage: x509.KeyUsageCertSign | x509.KeyUsageDigitalSignature, ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}, IPAddresses: []net.IP{net.ParseIP("127.0.0.1")}}
	der, e := x509.CreateCertificate(rand.Reader, certificate, certificate, public, private)
	if e != nil {
		t.Fatal(e)
	}
	path := filepath.Join(t.TempDir(), "ca.pem")
	if e = os.WriteFile(path, pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der}), 0600); e != nil {
		t.Fatal(e)
	}
	listener, e := net.Listen("tcp", "127.0.0.1:0")
	if e != nil {
		t.Fatal(e)
	}
	t.Cleanup(func() { listener.Close() })
	go func() {
		for {
			conn, e := listener.Accept()
			if e != nil {
				return
			}
			go func() {
				defer conn.Close()
				conn.SetDeadline(time.Now().Add(10 * time.Second))
				initial := make([]byte, 8)
				if _, e := io.ReadFull(conn, initial); e != nil || !bytes.Equal(initial, []byte{0, 0, 0, 8, 4, 210, 22, 47}) {
					return
				}
				if _, e := conn.Write([]byte{'S'}); e != nil {
					return
				}
				secure := tls.Server(conn, &tls.Config{MinVersion: tls.VersionTLS12, Certificates: []tls.Certificate{{Certificate: [][]byte{der}, PrivateKey: private}}})
				if secure.Handshake() != nil {
					return
				}
				protocol := pgproto3.NewBackend(secure, secure)
				if _, e := protocol.ReceiveStartupMessage(); e != nil {
					return
				}
				protocol.Send(&pgproto3.AuthenticationCleartextPassword{})
				if protocol.Flush() != nil {
					return
				}
				message, e := protocol.Receive()
				if e != nil {
					return
				}
				password, ok := message.(*pgproto3.PasswordMessage)
				if !ok || password.Password != "fixture-secret" {
					return
				}
				protocol.Send(&pgproto3.AuthenticationOk{})
				protocol.Send(&pgproto3.ParameterStatus{Name: "server_version", Value: "16.0"})
				protocol.Send(&pgproto3.ParameterStatus{Name: "client_encoding", Value: "UTF8"})
				protocol.Send(&pgproto3.ParameterStatus{Name: "standard_conforming_strings", Value: "on"})
				protocol.Send(&pgproto3.BackendKeyData{ProcessID: 1, SecretKey: []byte{0, 0, 0, 1}})
				protocol.Send(&pgproto3.ReadyForQuery{TxStatus: 'I'})
				if protocol.Flush() != nil {
					return
				}
				for {
					message, e := protocol.Receive()
					if e != nil {
						return
					}
					switch query := message.(type) {
					case *pgproto3.Terminate:
						return
					case *pgproto3.Query:
						if strings.Contains(query.String, "pg_database_size") {
							if len(storageDenied) > 0 && storageDenied[0] {
								protocol.Send(&pgproto3.ErrorResponse{Severity: "ERROR", Code: "42501", Message: "fixture-secret permission denied"})
							} else {
								protocol.Send(&pgproto3.RowDescription{Fields: []pgproto3.FieldDescription{{Name: []byte("pg_database_size"), DataTypeOID: 20, DataTypeSize: 8, TypeModifier: -1}}})
								protocol.Send(&pgproto3.DataRow{Values: [][]byte{[]byte("10485760")}})
							}
						}
						protocol.Send(&pgproto3.CommandComplete{CommandTag: []byte("SELECT 1")})
						protocol.Send(&pgproto3.ReadyForQuery{TxStatus: 'I'})
						if protocol.Flush() != nil {
							return
						}
					default:
						return
					}
				}
			}()
		}
	}()
	return listener.Addr().String(), path
}
func TestDatabaseConnectionPersistence(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	admin, e := pgxpool.New(ctx, url)
	if e != nil {
		t.Fatal(e)
	}
	defer admin.Close()
	schema := "pollybase_test_" + strings.ReplaceAll(id(), "-", "")
	if _, e = admin.Exec(ctx, "CREATE SCHEMA "+schema); e != nil {
		t.Fatal(e)
	}
	defer admin.Exec(ctx, "DROP SCHEMA "+schema+" CASCADE")
	cfg, e := pgxpool.ParseConfig(url)
	if e != nil {
		t.Fatal(e)
	}
	cfg.ConnConfig.RuntimeParams["search_path"] = schema
	db, e := pgxpool.NewWithConfig(ctx, cfg)
	if e != nil {
		t.Fatal(e)
	}
	defer db.Close()
	if _, e = db.Exec(ctx, schemaSQL); e != nil {
		t.Fatal(e)
	}
	server := &server{db, "http://localhost:3000", make(chan struct{}, 2)}
	owner, other, cid := id(), id(), id()
	for _, user := range []string{owner, other} {
		if _, e = db.Exec(ctx, "INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,'unused')", user, user+"@example.invalid"); e != nil {
			t.Fatal(e)
		}
	}
	if _, e = db.Exec(ctx, "INSERT INTO pollybase_clusters(id,user_id,name,plan,password_hash,topology,audience) VALUES($1,$2,'fixture','Developer','unused','Custom','Personal')", cid, owner); e != nil {
		t.Fatal(e)
	}
	token := strings.Repeat("a", 64)
	digest := sha256.Sum256([]byte(token))
	if _, e = db.Exec(ctx, "INSERT INTO pollybase_sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '1 day')", owner, hex.EncodeToString(digest[:])); e != nil {
		t.Fatal(e)
	}

	otherToken := strings.Repeat("b", 64)
	otherDigest := sha256.Sum256([]byte(otherToken))
	if _, e := db.Exec(ctx, "INSERT INTO pollybase_sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '1 day')", other, hex.EncodeToString(otherDigest[:])); e != nil {
		t.Fatal(e)
	}
	foreign := httptest.NewRequest("GET", "/api/clusters/"+cid+"/databases", nil)
	foreign.Header.Set("Cookie", "pollybase_session="+otherToken)
	foreignResponse := httptest.NewRecorder()
	server.handle(foreignResponse, foreign)
	if foreignResponse.Code != 404 {
		t.Fatal("database owner isolation", foreignResponse.Code)
	}
	address, ca := startPostgresTLSFixture(t)
	t.Setenv("DATABASE_ALLOWED_CIDRS", "127.0.0.1/32")
	t.Setenv("DATABASE_CA_FILE", ca)
	t.Setenv("DATABASE_ENCRYPTION_KEY", strings.Repeat("a1", 32))
	uri := "postgresql://tester:fixture-secret@" + address + "/fixture?sslmode=require"
	body := databaseInput{Name: "saved-db", Adapter: "postgres", Mode: "uri", TLS: true, URI: uri}
	call := func(path, method string, input any) *httptest.ResponseRecorder {
		encoded, _ := json.Marshal(input)
		r := httptest.NewRequest(method, "/api/clusters/"+cid+"/databases"+path, bytes.NewReader(encoded))
		r.Header.Set("Cookie", "pollybase_session="+token)
		r.Header.Set("Origin", server.origin)
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		server.handle(w, r)
		return w
	}
	if response := call("/test", "POST", body); response.Code != 200 {
		t.Fatal("TLS test", response.Code, response.Body.String())
	}
	var count int
	db.QueryRow(ctx, "SELECT count(*) FROM pollybase_database_connections").Scan(&count)
	if count != 0 {
		t.Fatal("test saved credentials")
	}
	response := call("", "POST", body)
	if response.Code != 201 {
		t.Fatal("save", response.Code, response.Body.String())
	}
	var result struct {
		ID string `json:"id"`
	}
	json.Unmarshal(response.Body.Bytes(), &result)
	var encrypted []byte
	var measuredSize int64
	if e = db.QueryRow(ctx, "SELECT capacity_bytes FROM pollybase_database_connections WHERE id=$1", result.ID).Scan(&measuredSize); e != nil || measuredSize != 10485760 {
		t.Fatal("database size was not persisted", e, measuredSize)
	}
	clusterRequest := httptest.NewRequest("GET", "/api/clusters", nil)
	clusterRequest.Header.Set("Cookie", "pollybase_session="+token)
	clusterResponse := httptest.NewRecorder()
	server.handle(clusterResponse, clusterRequest)
	var clusterResult struct {
		Clusters []cluster `json:"clusters"`
	}
	if e := json.Unmarshal(clusterResponse.Body.Bytes(), &clusterResult); e != nil || clusterResponse.Code != 200 || len(clusterResult.Clusters) != 1 || clusterResult.Clusters[0].DatabaseCount != 1 {
		t.Fatal("cluster directory did not return the actual database count", clusterResponse.Code)
	}
	if e = db.QueryRow(ctx, "SELECT credentials FROM pollybase_database_connections WHERE id=$1", result.ID).Scan(&encrypted); e != nil {
		t.Fatal(e)
	}
	if bytes.Contains(encrypted, []byte("fixture-secret")) {
		t.Fatal("plaintext credentials persisted")
	}
	plain, e := unsealDatabase(encrypted, cid)
	if e != nil || !strings.Contains(plain, "fixture-secret") {
		t.Fatal("encrypted credential round trip")
	}
	if _, e := unsealDatabase(encrypted, other); e == nil {
		t.Fatal("ciphertext not cluster-bound")
	}
	tampered := append([]byte(nil), encrypted...)
	tampered[len(tampered)-1] ^= 1
	if _, e := unsealDatabase(tampered, cid); e == nil {
		t.Fatal("tampered ciphertext accepted")
	}
	if listing := call("", "GET", nil); listing.Code != 200 || strings.Contains(listing.Body.String(), "fixture-secret") || strings.Contains(listing.Body.String(), "credentials") {
		t.Fatal("listing exposure", listing.Body.String())
	} else if !strings.Contains(listing.Body.String(), `"capacityBytes":10485760`) {
		t.Fatal("capacity missing from metadata")
	}
	if duplicate := call("", "POST", body); duplicate.Code != 409 {
		t.Fatal("duplicate database name")
	}
	if retest := call("/"+result.ID+"/test", "POST", nil); retest.Code != 200 {
		t.Fatal("stored credential reconnect", retest.Body.String())
	}
	var observations int
	if e := db.QueryRow(ctx, "SELECT jsonb_array_length(telemetry->'samples') FROM pollybase_database_connections WHERE id=$1", result.ID).Scan(&observations); e != nil || observations != 2 {
		t.Fatal("connection measurements were not persisted", e, observations)
	}
	seedSamples := make([]databaseTelemetrySample, 100)
	for index := range seedSamples {
		seedSamples[index] = databaseTelemetrySample{At: time.Now().UTC(), LatencyMS: 10}
	}
	seedJSON, _ := json.Marshal(seedSamples)
	_, e = db.Exec(ctx, "UPDATE pollybase_database_connections SET telemetry=jsonb_set(telemetry,'{samples}',$2::jsonb) WHERE id=$1", result.ID, string(seedJSON))
	if e != nil {
		t.Fatal(e)
	}
	if retest := call("/"+result.ID+"/test", "POST", nil); retest.Code != 200 {
		t.Fatal("bounded observation history", retest.Code)
	}
	if e := db.QueryRow(ctx, "SELECT jsonb_array_length(telemetry->'samples') FROM pollybase_database_connections WHERE id=$1", result.ID).Scan(&observations); e != nil || observations != 96 {
		t.Fatal("measurement history was not bounded", e, observations)
	}
	if observation := call("/"+result.ID+"/observe", "POST", nil); observation.Code != 200 {
		t.Fatal("automatic observation", observation.Code, observation.Body.String())
	}
	if cached := call("/"+result.ID+"/observe", "POST", nil); cached.Code != 200 || !strings.Contains(cached.Body.String(), `"cached":true`) {
		t.Fatal("automatic observations were not deduplicated", cached.Code)
	}
	var observationAttempts int
	if e := db.QueryRow(ctx, "SELECT attempts FROM pollybase_login_limits WHERE id=$1", "database-observe:"+owner).Scan(&observationAttempts); e != nil || observationAttempts != 1 {
		t.Fatal("cached observation consumed the test or sampling budget", e, observationAttempts)
	}
	if missing := call("/"+id()+"/observe", "POST", nil); missing.Code != 404 {
		t.Fatal("nonexistent observation did not fail closed", missing.Code)
	}
	t.Setenv("DATABASE_CA_FILE", "")
	if untrusted := call("/"+result.ID+"/test", "POST", nil); untrusted.Code != 422 || strings.Contains(untrusted.Body.String(), "fixture-secret") {
		t.Fatal("untrusted TLS accepted")
	}
	t.Setenv("DATABASE_CA_FILE", ca)
	body.Name = "second-db"
	if response := call("", "POST", body); response.Code != 201 {
		t.Fatal("second database", response.Body.String())
	}
	body.Name = "over-quota"
	if response := call("", "POST", body); response.Code != 409 {
		t.Fatal("quota not enforced", response.Body.String())
	}
	if response := call("/"+result.ID, "DELETE", nil); response.Code != 200 {
		t.Fatal("disconnect", response.Body.String())
	}
}
