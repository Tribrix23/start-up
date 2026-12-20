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

func TestSessionControls(t *testing.T) {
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
	owner, other := id(), id()
	for _, u := range []string{owner, other} {
		if _, e = db.Exec(ctx, "INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,'unused')", u, u+"@example.invalid"); e != nil {
			t.Fatal(e)
		}
		if _, e = db.Exec(ctx, "INSERT INTO pollybase_profiles(user_id,first_name,last_name) VALUES($1,'Test','User')", u); e != nil {
			t.Fatal(e)
		}
	}
	seed := func(user, token string) string {
		sum := sha256.Sum256([]byte(token))
		var session string
		if e := db.QueryRow(ctx, "INSERT INTO pollybase_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '1 day') RETURNING id", hex.EncodeToString(sum[:]), user).Scan(&session); e != nil {
			t.Fatal(e)
		}
		return session
	}

	raw := "pb_pat_" + strings.Repeat("d", 64)
	digest := sha256.Sum256([]byte(raw))
	_, e = db.Exec(ctx, "INSERT INTO pollybase_access_tokens(user_id,name,prefix,token_hash,scopes) VALUES($1,'test','pb_pat_dd',$2,ARRAY['clusters:read'])", owner, hex.EncodeToString(digest[:]))
	if e != nil {
		t.Fatal(e)
	}
	bearer := func(method string) int {
		r := httptest.NewRequest(method, "/api/clusters", nil)
		r.Header.Set("Authorization", "Bearer "+raw)
		w := httptest.NewRecorder()
		s.handle(w, r)
		return w.Code
	}
	if status := bearer("GET"); status != 200 {
		t.Fatalf("read token: %d", status)
	}
	if status := bearer("POST"); status != 403 {
		t.Fatalf("scope escalation: %d", status)
	}
	_, e = db.Exec(ctx, "UPDATE pollybase_access_tokens SET revoked_at=now() WHERE user_id=$1", owner)
	if e != nil {
		t.Fatal(e)
	}
	if status := bearer("GET"); status != 401 {
		t.Fatalf("revoked token: %d", status)
	}
	a, b, c := strings.Repeat("a", 64), strings.Repeat("b", 64), strings.Repeat("c", 64)
	aid, bid, cid := seed(owner, a), seed(owner, b), seed(other, c)
	call := func(method, path, body, token string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, path, strings.NewReader(body))
		r.Header.Set("Cookie", "pollybase_session="+token)
		r.Header.Set("Origin", s.origin)
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		s.handle(w, r)
		return w
	}

	notificationBody := `{"primaryEmail":"alerts@example.invalid","backupEmail":"","alerts":{"failoverEmail":false,"failoverInApp":true,"securityEmail":true,"securityInApp":false,"migrationEmail":true,"migrationInApp":true,"billingEmail":true,"billingInApp":true},"digest":"Off","quiet":true,"timezone":"Asia/Manila"}`
	if result := call("PUT", "/api/account/notifications", notificationBody, a); result.Code != 200 {
		t.Fatal("save notifications", result.Body.String())
	}
	if result := call("GET", "/api/account/notifications", "", a); result.Code != 200 || !strings.Contains(result.Body.String(), "alerts@example.invalid") {
		t.Fatal("load notifications", result.Body.String())
	}
	if result := call("GET", "/api/account/notifications", "", c); strings.Contains(result.Body.String(), "alerts@example.invalid") {
		t.Fatal("notification owner isolation")
	}
	if result := call("PUT", "/api/account/billing", `{"email":"billing@example.invalid","entity":"Test Org","country":"Philippines"}`, a); result.Code != 200 {
		t.Fatal("save billing", result.Body.String())
	}
	if result := call("GET", "/api/account/billing", "", a); result.Code != 200 || !strings.Contains(result.Body.String(), "Test Org") || !strings.Contains(result.Body.String(), `"methods":[]`) {
		t.Fatal("load billing", result.Body.String())
	}
	if result := call("GET", "/api/account/billing", "", c); result.Code != 200 || strings.Contains(result.Body.String(), "Test Org") {
		t.Fatal("billing owner isolation", result.Body.String())
	}
	if result := call("POST", "/api/account/billing/payment-setup", `{"method":"card","business":true,"organization":"Test Org","region":"Philippines","address":"Test street","taxType":"PH TIN","taxNumber":"dummy","default":true,"primaryAddress":true,"cardNumber":"NEVER_STORE_TEST","cvc":"SECRET_TEST"}`, a); result.Code != 409 {
		t.Fatal("provider setup must not fake success", result.Code)
	}
	var stored string
	if e := db.QueryRow(ctx, "SELECT business_details::text FROM pollybase_payment_setups WHERE user_id=$1", owner).Scan(&stored); e != nil || strings.Contains(stored, "NEVER_STORE") || strings.Contains(stored, "SECRET_TEST") {
		t.Fatal("raw payment data persisted")
	}
	if result := call("PUT", "/api/account/billing", `{"email":"not an email","country":"Philippines"}`, a); result.Code != 400 {
		t.Fatal("billing validation")
	}

	if result := call("GET", "/api/account/activity?category=Account", "", a); result.Code != 200 || !strings.Contains(result.Body.String(), "Billing details created") {
		t.Fatal("stored activity", result.Body.String())
	}
	if result := call("GET", "/api/account/activity?category=Account", "", c); result.Code != 200 || strings.Contains(result.Body.String(), "Billing details created") {
		t.Fatal("activity owner isolation", result.Body.String())
	}
	if result := call("GET", "/api/account/activity?category=Authentication", "", a); result.Code != 200 || strings.Contains(result.Body.String(), "Billing details") {
		t.Fatal("activity filter", result.Body.String())
	}
	if result := call("GET", "/api/account/activity?category=wrong", "", a); result.Code != 400 {
		t.Fatal("invalid filter", result.Code)
	}

	clusterID := id()
	if _, e := db.Exec(ctx, "INSERT INTO pollybase_clusters(id,user_id,name,plan,password_hash,topology,audience) VALUES($1,$2,'settings-test','Developer','unused','Custom','Personal')", clusterID, owner); e != nil {
		t.Fatal(e)
	}
	settingsPath := "/api/clusters/" + clusterID
	if result := call("GET", settingsPath+"/settings", "", a); result.Code != 200 || !strings.Contains(result.Body.String(), clusterID) {
		t.Fatal("load settings", result.Body.String())
	}
	if result := call("GET", settingsPath+"/settings", "", c); result.Code != 404 {
		t.Fatal("cluster settings isolation", result.Code)
	}
	if result := call("PATCH", settingsPath+"/settings", `{"name":"renamed-test","description":"Persist this","region":"eu-west-1","maintenance":"saturday"}`, a); result.Code != 200 {
		t.Fatal("save settings", result.Body.String())
	}
	if result := call("GET", settingsPath+"/settings", "", a); !strings.Contains(result.Body.String(), "Persist this") {
		t.Fatal("settings persistence")
	}
	if result := call("POST", settingsPath+"/cidr", `{"cidr":"not a network"}`, a); result.Code != 400 {
		t.Fatal("CIDR validation")
	}
	if result := call("POST", settingsPath+"/cidr", `{"cidr":"192.0.2.7/24","description":"Office"}`, a); result.Code != 201 {
		t.Fatal("CIDR save", result.Body.String())
	}
	if result := call("POST", settingsPath+"/cidr", `{"cidr":"192.0.2.0/24"}`, a); result.Code != 409 {
		t.Fatal("CIDR duplicate", result.Code)
	}
	probe := httptest.NewRequest("POST", "/api/cli/connect", nil)
	probe.RemoteAddr = "192.0.2.10:1234"
	if !s.allowClusterConnection(httptest.NewRecorder(), probe, clusterID) {
		t.Fatal("allowlisted connection denied")
	}
	probe.RemoteAddr = "198.51.100.2:1234"
	if s.allowClusterConnection(httptest.NewRecorder(), probe, clusterID) {
		t.Fatal("outside CIDR allowed")
	}
	probe.RemoteAddr = "127.0.0.1:1234"
	probe.Header.Set("X-Pollybase-Proxy", "1")
	if s.allowClusterConnection(httptest.NewRecorder(), probe, clusterID) {
		t.Fatal("untrusted proxy source allowed")
	}
	probe.RemoteAddr = "192.0.2.10:1234"
	if result := call("POST", settingsPath+"/lifecycle", `{"action":"pause"}`, a); result.Code != 200 {
		t.Fatal("pause", result.Body.String())
	}
	if s.allowClusterConnection(httptest.NewRecorder(), probe, clusterID) {
		t.Fatal("paused connection allowed")
	}
	if result := call("POST", settingsPath+"/lifecycle", `{"action":"resume"}`, a); result.Code != 200 {
		t.Fatal("resume", result.Body.String())
	}
	if !s.allowClusterConnection(httptest.NewRecorder(), probe, clusterID) {
		t.Fatal("resumed connection denied")
	}

	for _, environment := range []string{"development", "production"} {
		result := call("POST", settingsPath+"/keys", `{"name":"worker","environment":"`+environment+`","days":90,"scopes":["gateway:read"]}`, a)
		if result.Code != 201 {
			t.Fatal("key creation", result.Code, result.Body.String())
		}
		var generated struct {
			ID     string `json:"id"`
			Secret string `json:"secret"`
		}
		if e := json.Unmarshal(result.Body.Bytes(), &generated); e != nil {
			t.Fatal(e)
		}
		prefix := "pb_dev_"
		if environment == "production" {
			prefix = "pb_prod_"
		}
		if !strings.HasPrefix(generated.Secret, prefix) || len(generated.Secret) != len(prefix)+64 {
			t.Fatal("key environment prefix")
		}
		var hashed string
		if e := db.QueryRow(ctx, "SELECT token_hash FROM pollybase_cluster_api_keys WHERE id=$1", generated.ID).Scan(&hashed); e != nil {
			t.Fatal(e)
		}
		digest := sha256.Sum256([]byte(generated.Secret))
		if hashed != hex.EncodeToString(digest[:]) {
			t.Fatal("key not stored as hash")
		}
		if listing := call("GET", settingsPath+"/keys", "", a); listing.Code != 200 || strings.Contains(listing.Body.String(), generated.Secret) || strings.Contains(listing.Body.String(), "token_hash") {
			t.Fatal("key metadata exposure")
		}
		if result := call("GET", settingsPath+"/keys", "", c); result.Code != 404 {
			t.Fatal("key owner isolation")
		}
		keyRequest := func(path, method string) int {
			r := httptest.NewRequest(method, path, nil)
			r.RemoteAddr = "192.0.2.10:1234"
			r.Header.Set("Authorization", "Bearer "+generated.Secret)
			w := httptest.NewRecorder()
			s.handle(w, r)
			return w.Code
		}
		if status := keyRequest(settingsPath+"/settings", "GET"); status != 200 {
			t.Fatal("key read scope", status)
		}
		if status := keyRequest(settingsPath+"/settings", "PATCH"); status != 403 {
			t.Fatal("key scope escalation", status)
		}
		if status := keyRequest("/api/clusters/"+id()+"/settings", "GET"); status != 403 {
			t.Fatal("cross-cluster key access", status)
		}
		if status := keyRequest(settingsPath+"/keys", "POST"); status != 403 {
			t.Fatal("key minting escalation", status)
		}
		if _, e := db.Exec(ctx, "UPDATE pollybase_cluster_api_keys SET expires_at=now()-interval '1 minute' WHERE id=$1", generated.ID); e != nil {
			t.Fatal(e)
		}
		if status := keyRequest(settingsPath+"/settings", "GET"); status != 401 {
			t.Fatal("expired key accepted", status)
		}
		if result := call("DELETE", settingsPath+"/keys/"+generated.ID, "", a); result.Code != 200 {
			t.Fatal("revoke key", result.Body.String())
		}
		if status := keyRequest(settingsPath+"/settings", "GET"); status != 401 {
			t.Fatal("revoked key accepted", status)
		}
	}

	if _, e := db.Exec(ctx, "UPDATE pollybase_access_tokens SET revoked_at=NULL,scopes=ARRAY['clusters:delete'] WHERE user_id=$1", owner); e != nil {
		t.Fatal(e)
	}
	patRequest := httptest.NewRequest("DELETE", settingsPath+"/keys/"+id(), nil)
	patRequest.Header.Set("Authorization", "Bearer "+raw)
	patResponse := httptest.NewRecorder()
	s.handle(patResponse, patRequest)
	if patResponse.Code != 403 {
		t.Fatal("cluster deletion scope granted key management", patResponse.Code)
	}
	if result := call("POST", settingsPath+"/keys", `{"name":"invalid","environment":"production","days":90,"scopes":["account:admin"]}`, a); result.Code != 400 {
		t.Fatal("key scope validation")
	}
	if result := call("DELETE", settingsPath, `{"confirmation":"wrong"}`, a); result.Code != 404 {
		t.Fatal("delete confirmation")
	}
	if result := call("DELETE", settingsPath, `{"confirmation":"renamed-test"}`, a); result.Code != 200 {
		t.Fatal("delete cluster", result.Body.String())
	}
	var remaining int
	if e := db.QueryRow(ctx, "SELECT count(*) FROM pollybase_cluster_cidr_rules WHERE cluster_id=$1", clusterID).Scan(&remaining); e != nil || remaining != 0 {
		t.Fatal("CIDR cascade")
	}
	w := call("GET", "/api/account", "", a)
	if w.Code != 200 {
		t.Fatal(w.Body.String())
	}
	var account struct {
		Sessions []struct {
			ID      string `json:"id"`
			Current bool   `json:"current"`
		} `json:"sessions"`
	}
	if e = json.Unmarshal(w.Body.Bytes(), &account); e != nil || len(account.Sessions) != 2 {
		t.Fatal("session listing", e)
	}
	found := false
	for _, row := range account.Sessions {
		if row.ID == aid {
			found = row.Current
		}
	}
	if !found || strings.Contains(w.Body.String(), "token_hash") || strings.Contains(w.Body.String(), "expiresAt") {
		t.Fatal("session exposure/current marker")
	}
	target := "/api/account/sessions/signout"
	if w = call("POST", target, `{"id":"`+cid+`"}`, a); w.Code != 404 {
		t.Fatal("cross-user revoke", w.Code)
	}
	if w = call("POST", target, `{"id":"`+bid+`"}`, a); w.Code != 200 || !strings.Contains(w.Body.String(), `"signedOutCurrent":false`) {
		t.Fatal("single revoke", w.Body.String())
	}
	if w = call("GET", "/api/account", "", b); w.Code != 401 {
		t.Fatal("revoked token still valid")
	}
	seed(owner, strings.Repeat("d", 64))
	if _, e = db.Exec(ctx, "INSERT INTO pollybase_mfa(user_id,require_destructive) VALUES($1,true)", owner); e != nil {
		t.Fatal(e)
	}
	if w = call("POST", target, `{"all":true}`, a); w.Code != 403 {
		t.Fatal("all-device signout must require MFA when configured", w.Code)
	}
	sum := sha256.Sum256([]byte(a))
	if _, e = db.Exec(ctx, "UPDATE pollybase_sessions SET mfa_verified_at=now() WHERE token_hash=$1", hex.EncodeToString(sum[:])); e != nil {
		t.Fatal(e)
	}
	if w = call("POST", target, `{"all":true}`, a); w.Code != 200 || !strings.Contains(w.Body.String(), `"signedOutCurrent":true`) {
		t.Fatal("sign out all", w.Body.String())
	}
	if w = call("GET", "/api/account", "", a); w.Code != 401 {
		t.Fatal("current session survived all signout")
	}
	if w = call("GET", "/api/account", "", c); w.Code != 200 {
		t.Fatal("other account affected")
	}
	self := strings.Repeat("e", 64)
	selfID := seed(owner, self)
	db.Exec(ctx, "UPDATE pollybase_mfa SET require_destructive=true WHERE user_id=$1", owner)
	if w = call("POST", target, `{"id":"`+selfID+`"}`, self); w.Code != 200 {
		t.Fatal("self logout should remain available", w.Body.String())
	}
}
