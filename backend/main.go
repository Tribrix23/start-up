package main

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/scrypt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"regexp"
	"strings"
	"syscall"
	"time"
)

//go:embed schema.sql
var schemaSQL string

type server struct {
	db     *pgxpool.Pool
	origin string
	hashes chan struct{}
}
type cluster struct {
	ID            string    `json:"id"`
	Name          string    `json:"name"`
	Plan          string    `json:"plan"`
	PlanStatus    string    `json:"planStatus"`
	Topology      string    `json:"topology"`
	Audience      string    `json:"audience"`
	UseCase       string    `json:"useCase"`
	Provider      string    `json:"provider"`
	Blueprint     *string   `json:"blueprint"`
	Status        string    `json:"status"`
	CreatedAt     time.Time `json:"createdAt"`
	DatabaseCount int       `json:"databaseCount"`
}
type input struct {
	Name      string `json:"name"`
	Plan      string `json:"plan"`
	Topology  string `json:"topology"`
	Audience  string `json:"audience"`
	UseCase   string `json:"useCase"`
	Provider  string `json:"provider"`
	Blueprint string `json:"blueprint"`
	Password  string `json:"password"`
}

var names = regexp.MustCompile(`^[a-zA-Z0-9][a-zA-Z0-9 _-]{1,62}$`)
var uuidPattern = regexp.MustCompile(`^[a-f0-9-]{36}$`)
var nodes = map[string][]string{"multi-provider-ha": {"Primary writer", "Read mirror 01", "Read mirror 02"}, "sharded-postgresql": {"Query router", "Shard 01", "Shard 02", "Shard 03"}, "vpc-agent-bridge": {"Control plane", "VPC agent", "Private database"}}
var topology = map[string]string{"multi-provider-ha": "Mirrored", "sharded-postgresql": "Sharded", "vpc-agent-bridge": "Private bridge"}

func allowed(v string, choices ...string) bool {
	for _, c := range choices {
		if v == c {
			return true
		}
	}
	return false
}
func validate(v input) bool {
	return names.MatchString(v.Name) && allowed(v.Plan, "Developer", "Pro", "Business Basic", "Business Pro", "Enterprise") && allowed(v.Topology, "Custom", "Mirrored", "Sharded", "Private bridge") && allowed(v.Audience, "Personal", "Startup team", "Enterprise platform") && allowed(v.UseCase, "", "Multi-provider HA topology", "Sharded PostgreSQL cluster", "Cross-cloud read replication", "Zero-downtime migration") && allowed(v.Provider, "", "AWS RDS", "Neon", "Supabase", "MongoDB Atlas", "Multiple providers") && (v.Blueprint == "" || topology[v.Blueprint] == v.Topology) && len(v.Password) >= 12 && len(v.Password) <= 128 && strings.TrimSpace(v.Password) != ""
}
func id() string {
	var b [16]byte
	if _, e := rand.Read(b[:]); e != nil {
		panic(e)
	}
	b[6] = (b[6] & 15) | 64
	b[8] = (b[8] & 63) | 128
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[:4], b[4:6], b[6:8], b[8:10], b[10:])
}
func hash(password string) (string, error) {
	salt := make([]byte, 16)
	if _, e := rand.Read(salt); e != nil {
		return "", e
	}
	key, e := scrypt.Key([]byte(password), salt, 32768, 8, 3, 64)
	return "scrypt-v1$" + hex.EncodeToString(salt) + "$" + hex.EncodeToString(key), e
}
func verify(password, encoded string) bool {
	p := strings.Split(encoded, "$")
	if len(p) != 3 || p[0] != "scrypt-v1" {
		return false
	}
	salt, e := hex.DecodeString(p[1])
	expected, e2 := hex.DecodeString(p[2])
	if e != nil || e2 != nil || len(salt) != 16 || len(expected) != 64 {
		return false
	}
	actual, e := scrypt.Key([]byte(password), salt, 32768, 8, 3, 64)
	return e == nil && subtle.ConstantTimeCompare(actual, expected) == 1
}
func respond(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
func fail(w http.ResponseWriter, status int, msg string) {
	respond(w, status, map[string]string{"error": msg})
}
func decode(w http.ResponseWriter, r *http.Request, v any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	d := json.NewDecoder(r.Body)
	if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") || d.Decode(v) != nil {
		fail(w, 400, "Invalid JSON request.")
		return false
	}
	return true
}
func (s *server) auth(w http.ResponseWriter, r *http.Request) (string, bool) {
	if strings.HasPrefix(r.Header.Get("Authorization"), "Bearer ") {
		raw := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
		if strings.HasPrefix(raw, "pb_dev_") || strings.HasPrefix(raw, "pb_prod_") {
			return s.authClusterKey(w, r, raw)
		}
		if len(raw) != 71 || !strings.HasPrefix(raw, "pb_pat_") {
			fail(w, 401, "Invalid access token.")
			return "", false
		}
		sum := sha256.Sum256([]byte(raw))
		var user string
		var scopes []string
		err := s.db.QueryRow(r.Context(), "SELECT user_id,scopes FROM pollybase_access_tokens WHERE token_hash=$1 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>now())", hex.EncodeToString(sum[:])).Scan(&user, &scopes)
		if err != nil {
			fail(w, 401, "Invalid or expired access token.")
			return "", false
		}
		scope := ""
		switch {
		case strings.HasPrefix(r.URL.Path, "/api/clusters/") && strings.Contains(r.URL.Path, "/automations"):
			if r.Method == "GET" {
				scope = "clusters:read"
			} else {
				scope = "clusters:write"
			}
		case strings.HasPrefix(r.URL.Path, "/api/clusters/") && strings.Contains(r.URL.Path, "/sql-sharding"):
			scope = "clusters:write"
		case strings.HasPrefix(r.URL.Path, "/api/clusters/") && strings.Contains(r.URL.Path, "/sharding"):
			if strings.HasSuffix(r.URL.Path, "/query") && r.Method == "POST" {
				scope = "gateway:read"
			} else if strings.Contains(r.URL.Path, "/records") {
				if r.Method == "GET" {
					scope = "gateway:read"
				} else {
					scope = "gateway:write"
				}
			} else if r.Method == "GET" {
				scope = "clusters:read"
			} else {
				scope = "clusters:write"
			}
		case strings.HasPrefix(r.URL.Path, "/api/clusters/") && strings.HasSuffix(r.URL.Path, "/topology") && r.Method == "GET":
			scope = "clusters:read"
		case strings.HasPrefix(r.URL.Path, "/api/clusters/") && strings.Contains(r.URL.Path, "/topology") && r.Method != "GET":
			scope = "clusters:write"

		case strings.HasPrefix(r.URL.Path, "/api/clusters/") && strings.Contains(r.URL.Path, "/databases") && r.Method == "GET":
			scope = "databases:read"
		case strings.HasPrefix(r.URL.Path, "/api/clusters/") && strings.Contains(r.URL.Path, "/databases") && r.Method == "POST":
			scope = "databases:connect"
		case strings.HasPrefix(r.URL.Path, "/api/clusters/") && strings.Contains(r.URL.Path, "/databases/") && r.Method == "DELETE":
			scope = "databases:disconnect"
		case strings.HasPrefix(r.URL.Path, "/api/clusters/") && strings.HasSuffix(r.URL.Path, "/settings") && r.Method == "GET":
			scope = "clusters:read"
		case strings.HasPrefix(r.URL.Path, "/api/clusters/") && strings.HasSuffix(r.URL.Path, "/settings") && r.Method == "PATCH":
			scope = "clusters:settings"
		case strings.HasPrefix(r.URL.Path, "/api/clusters/") && strings.HasSuffix(r.URL.Path, "/lifecycle") && r.Method == "POST":
			scope = "clusters:lifecycle"
		case strings.HasPrefix(r.URL.Path, "/api/clusters/") && strings.Contains(r.URL.Path, "/cidr") && (r.Method == "POST" || r.Method == "DELETE"):
			scope = "clusters:security"
		case r.URL.Path == "/api/clusters" && r.Method == "GET":
			scope = "clusters:read"
		case r.URL.Path == "/api/clusters" && r.Method == "POST":
			scope = "clusters:create"
		case strings.HasPrefix(r.URL.Path, "/api/clusters/") && len(strings.Split(strings.Trim(r.URL.Path, "/"), "/")) == 3 && r.Method == "DELETE":
			scope = "clusters:delete"
		case r.URL.Path == "/api/cli/connect" && r.Method == "POST":
			scope = "cli:connect"
		case r.URL.Path == "/api/account" && r.Method == "GET":
			scope = "account:read"
		case r.URL.Path == "/api/account/profile" && r.Method == "PATCH":
			scope = "profile:write"
		case r.URL.Path == "/api/account/preferences" && r.Method == "PUT":
			scope = "preferences:write"
		case strings.HasPrefix(r.URL.Path, "/api/account/sessions/") && r.Method == "POST":
			scope = "sessions:revoke"
		}
		if scope == "" || !allowed(scope, scopes...) {
			fail(w, 403, "Access token does not grant this permission.")
			return "", false
		}
		_, _ = s.db.Exec(r.Context(), "UPDATE pollybase_access_tokens SET last_used_at=now() WHERE token_hash=$1", hex.EncodeToString(sum[:]))
		return user, true
	}

	if r.Method != "GET" && r.Header.Get("Origin") != s.origin {
		fail(w, 403, "Forbidden")
		return "", false
	}
	var token string
	for _, name := range []string{"__Host-pollybase_session", "pollybase_session"} {
		if c, e := r.Cookie(name); e == nil {
			token = c.Value
			break
		}
	}
	if len(token) != 64 {
		fail(w, 401, "Sign in first.")
		return "", false
	}
	sum := sha256.Sum256([]byte(token))
	var user string
	if e := s.db.QueryRow(r.Context(), "SELECT user_id FROM pollybase_sessions WHERE token_hash=$1 AND expires_at>now()", hex.EncodeToString(sum[:])).Scan(&user); e != nil {
		if errors.Is(e, pgx.ErrNoRows) {
			fail(w, 401, "Sign in first.")
		} else {
			fail(w, 503, "Database unavailable.")
		}
		return "", false
	}
	return user, true
}
func (s *server) handle(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()
	r = r.WithContext(ctx)
	if r.URL.Path == "/healthz" {
		if s.db.Ping(ctx) != nil {
			fail(w, 503, "Unavailable")
		} else {
			respond(w, 200, map[string]bool{"ok": true})
		}
		return
	}
	user, ok := s.auth(w, r)
	if !ok {
		return
	}
	if s.nativeSQLAPI(w, r, user) {
		return
	}
	if s.shardingAPI(w, r, user) {
		return
	}
	if s.policyDelete(w, r, user) {
		return
	}
	if s.automationAPI(w, r, user) {
		return
	}
	if s.clusterTopology(w, r, user) {
		return
	}
	if s.databaseConnections(w, r, user) {
		return
	}
	if s.clusterKeys(w, r, user) {
		return
	}
	if s.clusterSettings(w, r, user) {
		return
	}
	if strings.HasPrefix(r.URL.Path, "/api/account") {
		s.account(w, r, user)
		return
	}
	if r.URL.Path == "/api/clusters" && r.Method == "GET" {
		rows, e := s.db.Query(ctx, `SELECT c.id,c.name,c.plan,c.plan_status,c.topology,c.audience,c.use_case,c.provider,c.blueprint,c.status,c.created_at,(SELECT count(*) FROM pollybase_database_connections d WHERE d.cluster_id=c.id AND d.user_id=$1) FROM pollybase_clusters c WHERE c.user_id=$1 ORDER BY c.created_at DESC`, user)
		if e != nil {
			fail(w, 503, "Could not load clusters.")
			return
		}
		defer rows.Close()
		result := []cluster{}
		for rows.Next() {
			var c cluster
			if rows.Scan(&c.ID, &c.Name, &c.Plan, &c.PlanStatus, &c.Topology, &c.Audience, &c.UseCase, &c.Provider, &c.Blueprint, &c.Status, &c.CreatedAt, &c.DatabaseCount) != nil {
				fail(w, 503, "Could not load clusters.")
				return
			}
			result = append(result, c)
		}
		if rows.Err() != nil {
			fail(w, 503, "Could not load clusters.")
			return
		}
		respond(w, 200, map[string]any{"clusters": result})
		return
	}
	if r.URL.Path == "/api/clusters" && r.Method == "POST" {
		var v input
		if !decode(w, r, &v) {
			return
		}
		v.Name = strings.TrimSpace(v.Name)
		if !validate(v) {
			fail(w, 400, "Invalid cluster fields or password (12–128 characters required).")
			return
		}
		select {
		case s.hashes <- struct{}{}:
			defer func() { <-s.hashes }()
		default:
			fail(w, 429, "Server busy. Try again shortly.")
			return
		}
		secret, e := hash(v.Password)
		if e != nil {
			fail(w, 503, "Could not create cluster.")
			return
		}
		tx, e := s.db.Begin(ctx)
		if e != nil {
			fail(w, 503, "Database unavailable.")
			return
		}
		defer tx.Rollback(ctx)
		status := "requested"
		if v.Plan == "Developer" {
			status = "active"
		}
		var blueprint any
		if v.Blueprint != "" {
			blueprint = v.Blueprint
		}
		cid := id()
		_, e = tx.Exec(ctx, `INSERT INTO pollybase_clusters(id,user_id,name,plan,plan_status,password_hash,topology,audience,use_case,provider,blueprint) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, cid, user, v.Name, v.Plan, status, secret, v.Topology, v.Audience, v.UseCase, v.Provider, blueprint)
		if e != nil {
			var pg *pgconn.PgError
			if errors.As(e, &pg) && pg.Code == "23505" {
				fail(w, 409, "A cluster with this name already exists.")
			} else {
				fail(w, 503, "Could not create cluster.")
			}
			return
		}
		for pos, name := range nodes[v.Blueprint] {
			if _, e = tx.Exec(ctx, "INSERT INTO pollybase_cluster_nodes(id,cluster_id,position,name) VALUES($1,$2,$3,$4)", id(), cid, pos, name); e != nil {
				fail(w, 503, "Could not save blueprint.")
				return
			}
		}
		if tx.Commit(ctx) != nil {
			fail(w, 503, "Could not create cluster.")
			return
		}
		respond(w, 201, map[string]any{"cluster": map[string]any{"id": cid, "name": v.Name, "plan": v.Plan, "planStatus": status, "topology": v.Topology, "audience": v.Audience, "useCase": v.UseCase, "provider": v.Provider, "blueprint": blueprint, "status": "configured"}})
		return
	}
	if strings.HasPrefix(r.URL.Path, "/api/clusters/") && r.Method == "DELETE" {
		if !s.destructive(w, r, user) {
			return
		}
		cid := strings.TrimPrefix(r.URL.Path, "/api/clusters/")
		if !uuidPattern.MatchString(cid) {
			fail(w, 404, "Cluster not found.")
			return
		}
		var confirmation struct {
			Name string `json:"confirmation"`
		}
		if !decode(w, r, &confirmation) {
			return
		}
		if confirmation.Name == "" {
			fail(w, 400, "Type the exact cluster name to confirm deletion.")
			return
		}
		tag, e := s.db.Exec(ctx, "DELETE FROM pollybase_clusters WHERE id=$1 AND user_id=$2 AND name=$3", cid, user, confirmation.Name)
		if e != nil {
			fail(w, 503, "Could not delete cluster.")
			return
		}
		if tag.RowsAffected() == 0 {
			fail(w, 404, "Cluster not found.")
			return
		}
		respond(w, 200, map[string]bool{"deleted": true})
		return
	}
	if r.URL.Path == "/api/cli/connect" && r.Method == "POST" {
		var v input
		if !decode(w, r, &v) {
			return
		}
		if len(v.Password) > 128 || len(v.Name) > 63 {
			fail(w, 400, "Invalid request.")
			return
		}
		tag, e := s.db.Exec(ctx, `INSERT INTO pollybase_login_limits(id,window_started,attempts) VALUES($1,now(),1) ON CONFLICT(id) DO UPDATE SET attempts=CASE WHEN pollybase_login_limits.window_started<now()-interval '15 minutes' THEN 1 ELSE pollybase_login_limits.attempts+1 END,window_started=CASE WHEN pollybase_login_limits.window_started<now()-interval '15 minutes' THEN now() ELSE pollybase_login_limits.window_started END WHERE pollybase_login_limits.attempts<10 OR pollybase_login_limits.window_started<now()-interval '15 minutes'`, "cli:"+user)
		if e != nil {
			fail(w, 503, "Database unavailable.")
			return
		}
		if tag.RowsAffected() == 0 {
			fail(w, 429, "Too many connection attempts. Try again in 15 minutes.")
			return
		}
		select {
		case s.hashes <- struct{}{}:
			defer func() { <-s.hashes }()
		default:
			fail(w, 429, "Server busy. Try again shortly.")
			return
		}
		var cid, secret string
		e = s.db.QueryRow(ctx, "SELECT id,password_hash FROM pollybase_clusters WHERE user_id=$1 AND lower(name)=lower($2)", user, v.Name).Scan(&cid, &secret)
		if errors.Is(e, pgx.ErrNoRows) {
			_, _ = hash(v.Password)
			fail(w, 401, "Cluster name or password is incorrect.")
			return
		}
		if e != nil {
			fail(w, 503, "Database unavailable.")
			return
		}
		if !s.allowClusterConnection(w, r, cid) {
			return
		}
		if !verify(v.Password, secret) {
			fail(w, 401, "Cluster name or password is incorrect.")
			return
		}
		connection := id()
		var at time.Time
		e = s.db.QueryRow(ctx, "INSERT INTO pollybase_cli_connections(id,cluster_id,user_id,client_name) VALUES($1,$2,$3,'pollybase-cli') RETURNING connected_at", connection, cid, user).Scan(&at)
		if e != nil {
			fail(w, 503, "Could not connect.")
			return
		}
		respond(w, 200, map[string]any{"clusterId": cid, "connection": map[string]any{"id": connection, "connected_at": at}})
		return
	}
	fail(w, 404, "Not found.")
}
func main() {
	ctx := context.Background()
	cfg, e := pgxpool.ParseConfig(os.Getenv("DATABASE_URL"))
	if e != nil {
		log.Fatal("Invalid DATABASE_URL")
	}
	cfg.MaxConns = 10
	cfg.MinConns = 1
	cfg.MaxConnIdleTime = 5 * time.Minute
	db, e := pgxpool.NewWithConfig(ctx, cfg)
	if e != nil {
		log.Fatal("Could not configure database")
	}
	defer db.Close()
	defer closeActivityPool(db)
	if db.Ping(ctx) != nil {
		log.Fatal("Database unavailable")
	}
	if _, err := db.Exec(ctx, schemaSQL); err != nil {
		log.Fatal("Could not apply database schema")
	}
	origin := os.Getenv("PUBLIC_ORIGIN")
	if origin == "" {
		origin = "http://localhost:3000"
	}
	addr := os.Getenv("GO_LISTEN_ADDR")
	if addr == "" {
		addr = "127.0.0.1:8081"
	}
	s := &server{db, origin, make(chan struct{}, 2)}
	defer closeShardPools()
	httpServer := &http.Server{Addr: addr, Handler: http.HandlerFunc(s.handle), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, WriteTimeout: 20 * time.Second, IdleTimeout: 60 * time.Second}
	log.Printf("Go cluster API listening on %s", addr)
	stop, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()
	go s.runTableUniqueResidencyWorker(stop)
	go s.runShardWorker(stop)
	go s.runAutomationWorker(stop)
	go s.runShardImportWorker(stop)
	go func() {
		<-stop.Done()
		shutdown, done := context.WithTimeout(context.Background(), 10*time.Second)
		defer done()
		_ = httpServer.Shutdown(shutdown)
	}()
	if err := httpServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Print("Go service stopped unexpectedly")
	}
}
