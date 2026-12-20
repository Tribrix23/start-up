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
 if _,e=db.Exec(ctx,"INSERT INTO pollybase_mfa(user_id,require_destructive) VALUES($1,true)",owner);e!=nil{t.Fatal(e)}
 if w=call("POST",target,`{"all":true}`,a);w.Code!=403{t.Fatal("all-device signout must require MFA when configured",w.Code)}
 sum:=sha256.Sum256([]byte(a));if _,e=db.Exec(ctx,"UPDATE pollybase_sessions SET mfa_verified_at=now() WHERE token_hash=$1",hex.EncodeToString(sum[:]));e!=nil{t.Fatal(e)}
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
