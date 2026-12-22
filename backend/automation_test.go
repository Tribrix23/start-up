package main

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http/httptest"
	"testing"
	"time"
)

func exerciseAutomation(t *testing.T, ctx context.Context, s *server, cid, owner, other, pid string) {
	t.Helper()
	call := func(user, method, path string, input any) *httptest.ResponseRecorder {
		raw, _ := json.Marshal(input)
		r := httptest.NewRequest(method, "/api/clusters/"+cid+"/automations"+path, bytes.NewReader(raw))
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		s.automationAPI(w, r, user)
		return w
	}
	body := map[string]any{"name": "Health fixture", "policyId": pid, "intervalSeconds": 300}
	if w := call(other, "POST", "", body); w.Code != 404 {
		t.Fatal("foreign automation accepted", w.Code)
	}
	if w := call(owner, "POST", "", map[string]any{"name": "Bad", "policyId": pid, "intervalSeconds": 1}); w.Code != 400 {
		t.Fatal("invalid schedule accepted", w.Code)
	}
	if w := call(owner, "POST", "", map[string]any{"name": "Bad", "policyId": id(), "intervalSeconds": 300}); w.Code != 400 {
		t.Fatal("foreign policy accepted", w.Code)
	}
	w := call(owner, "POST", "", body)
	if w.Code != 201 {
		t.Fatal("create automation", w.Code, w.Body.String())
	}
	var created struct{ ID string }
	_ = json.Unmarshal(w.Body.Bytes(), &created)
	if w := call(owner, "PATCH", "/"+created.ID, map[string]bool{"enabled": false}); w.Code != 200 {
		t.Fatal("pause automation", w.Body.String())
	}
	if w := call(owner, "POST", "/"+created.ID+"/run", map[string]bool{}); w.Code != 409 {
		t.Fatal("paused rule executed")
	}
	if w := call(owner, "PATCH", "/"+created.ID, map[string]bool{"enabled": true}); w.Code != 200 {
		t.Fatal("resume automation", w.Body.String())
	}
	if w := call(owner, "POST", "/"+created.ID+"/run", map[string]bool{}); w.Code != 202 {
		t.Fatal("run now", w.Body.String())
	}
	worker, stop := context.WithCancel(ctx)
	finished := make(chan struct{})
	go func() { s.runAutomationWorker(worker); close(finished) }()
	defer func() { stop(); <-finished }()
	deadline := time.Now().Add(12 * time.Second)
	for {
		var status, summary string
		e := s.db.QueryRow(ctx, "SELECT status,summary FROM pollybase_automation_runs WHERE rule_id=$1 ORDER BY started_at DESC LIMIT 1", created.ID).Scan(&status, &summary)
		if e == nil && status == "succeeded" {
			break
		}
		if e == nil && status == "failed" {
			t.Fatal("health execution failed", summary)
		}
		if time.Now().After(deadline) {
			t.Fatal("automation did not execute", e, status, summary)
		}
		time.Sleep(100 * time.Millisecond)
	}
	if w := call(owner, "GET", "", nil); w.Code != 200 || !bytes.Contains(w.Body.Bytes(), []byte(`"succeeded"`)) {
		t.Fatal("run history unavailable", w.Body.String())
	}
}
