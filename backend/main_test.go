package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"github.com/jackc/pgx/v5/pgxpool"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func TestPassword(t *testing.T) {
	h, e := hash("Cluster-test-password!")
	if e != nil || !verify("Cluster-test-password!", h) || verify("wrong", h) {
		t.Fatal("password hash roundtrip failed")
	}
	if verify("x", "invalid") {
		t.Fatal("malformed hash accepted")
	}
}
func TestIntegration(t *testing.T) {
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
	s := &server{db, "http://localhost:3000", make(chan struct{}, 2)}
	token := strings.Repeat("a", 64)
	other := strings.Repeat("b", 64)
	for i, tok := range []string{token, other} {
		u := id()
		_, e = db.Exec(ctx, "INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,'unused')", u, string(rune('a'+i))+"@example.invalid")
		if e != nil {
			t.Fatal(e)
		}
		if _, e = db.Exec(ctx, "INSERT INTO pollybase_profiles(user_id,first_name,last_name) VALUES($1,'Test','User')", u); e != nil {
			t.Fatal(e)
		}
		sum := sha256.Sum256([]byte(tok))
		_, e = db.Exec(ctx, "INSERT INTO pollybase_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '1 day')", hex.EncodeToString(sum[:]), u)
		if e != nil {
			t.Fatal(e)
		}
	}
	call := func(method, path, body, tok string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, path, strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("Origin", s.origin)
		if tok != "" {
			r.Header.Set("Cookie", "pollybase_session="+tok)
		}
		w := httptest.NewRecorder()
		s.handle(w, r)
		return w
	}
	if w := call("PATCH", "/api/account/profile", `{"firstName":"Owner","lastName":"One","username":"owner-one"}`, token); w.Code != 200 {
		t.Fatal("profile", w.Code, w.Body.String())
	}
	if w := call("GET", "/api/account", "", other); strings.Contains(w.Body.String(), "owner-one") {
		t.Fatal("profile leaked across users")
	}
	if w := call("PUT", "/api/account/preferences", `{"theme":"dark","tint":12,"contrast":23,"brightness":90,"layerContrast":100,"sidebar":"Open","shortcuts":{"command":true}}`, token); w.Code != 200 {
		t.Fatal("preferences", w.Code, w.Body.String())
	}
	if w := call("GET", "/api/account", "", token); !strings.Contains(w.Body.String(), "owner-one") || !strings.Contains(w.Body.String(), `"theme":"dark"`) {
		t.Fatal("account persistence", w.Body.String())
	}
	body := `{"name":"test-cluster","plan":"Developer","topology":"Mirrored","audience":"Personal","useCase":"","provider":"Multiple providers","blueprint":"multi-provider-ha","password":"Cluster-test-password!"}`
	if w := call("POST", "/api/clusters", body, ""); w.Code != 401 {
		t.Fatal(w.Code)
	}
	w := call("POST", "/api/clusters", body, token)
	if w.Code != 201 {
		t.Fatal(w.Code, w.Body.String())
	}
	var result struct {
		Cluster cluster `json:"cluster"`
	}
	if json.Unmarshal(w.Body.Bytes(), &result) != nil {
		t.Fatal("invalid response")
	}
	cid := result.Cluster.ID
	if w = call("POST", "/api/clusters", body, token); w.Code != 409 {
		t.Fatal("duplicate name", w.Code)
	}
	var count int
	if e = db.QueryRow(ctx, "SELECT count(*) FROM pollybase_cluster_nodes WHERE cluster_id=$1", cid).Scan(&count); e != nil || count != 3 {
		t.Fatal("blueprint nodes", count, e)
	}
	if w = call("GET", "/api/clusters", "", other); !strings.Contains(w.Body.String(), `"clusters":[]`) {
		t.Fatal("owner isolation", w.Body.String())
	}
	if w = call("POST", "/api/cli/connect", `{"name":"test-cluster","password":"Cluster-test-password!"}`, token); w.Code != 200 {
		t.Fatal("cli", w.Code, w.Body.String())
	}
	for i := 0; i < 9; i++ {
		if w = call("POST", "/api/cli/connect", `{"name":"test-cluster","password":"wrong"}`, token); w.Code != 401 {
			t.Fatal("wrong password", w.Code)
		}
	}
	if w = call("POST", "/api/cli/connect", `{"name":"test-cluster","password":"wrong"}`, token); w.Code != 429 {
		t.Fatal("attempt limit", w.Code)
	}
	if w = call("DELETE", "/api/clusters/"+cid, `{"confirmation":"test-cluster"}`, other); w.Code != 404 {
		t.Fatal("unauthorized deletion", w.Code)
	}
	if w = call("DELETE", "/api/clusters/"+cid, `{}`, token); w.Code != 400 {
		t.Fatal("missing confirmation", w.Code)
	}
	if w = call("DELETE", "/api/clusters/"+cid, `{"confirmation":"TEST-CLUSTER"}`, token); w.Code != 404 {
		t.Fatal("incorrect confirmation", w.Code)
	}
	var owner string
	sum := sha256.Sum256([]byte(token))
	if e = db.QueryRow(ctx, "SELECT user_id FROM pollybase_sessions WHERE token_hash=$1", hex.EncodeToString(sum[:])).Scan(&owner); e != nil {
		t.Fatal(e)
	}
	if _, e = db.Exec(ctx, "INSERT INTO pollybase_mfa(user_id,require_destructive) VALUES($1,true)", owner); e != nil {
		t.Fatal(e)
	}
	if w = call("DELETE", "/api/clusters/"+cid, `{"confirmation":"test-cluster"}`, token); w.Code != 403 {
		t.Fatal("destructive action missing MFA", w.Code)
	}
	if _, e = db.Exec(ctx, "UPDATE pollybase_sessions SET mfa_verified_at=now() WHERE token_hash=$1", hex.EncodeToString(sum[:])); e != nil {
		t.Fatal(e)
	}
	if w = call("DELETE", "/api/clusters/"+cid, `{"confirmation":"test-cluster"}`, token); w.Code != 200 {
		t.Fatal("delete", w.Code)
	}
	for _, table := range []string{"pollybase_clusters", "pollybase_cluster_nodes", "pollybase_cli_connections"} {
		if e = db.QueryRow(ctx, "SELECT count(*) FROM "+table).Scan(&count); e != nil || count != 0 {
			t.Fatal("cascade", table, count, e)
		}
	}
}
