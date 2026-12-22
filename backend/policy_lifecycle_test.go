package main

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http/httptest"
	"testing"
	"time"
)

func exercisePolicyDelete(t *testing.T, ctx context.Context, s *server, cid, owner, other, pid, collection string) {
	t.Helper()
	var raw []byte
	var graph topologyGraph
	var revision int64
	if err := s.db.QueryRow(ctx, "SELECT revision,graph FROM pollybase_cluster_topologies WHERE cluster_id=$1", cid).Scan(&revision, &raw); err != nil {
		t.Fatal(err)
	}
	if json.Unmarshal(raw, &graph) != nil {
		t.Fatal("invalid graph")
	}
	name := ""
	for _, edge := range graph.Edges {
		if edge.ID == pid {
			name = edge.Name
		}
	}
	call := func(user, confirmed string, rev int64) *httptest.ResponseRecorder {
		body, _ := json.Marshal(map[string]any{"name": confirmed, "revision": rev})
		request := httptest.NewRequest("DELETE", "/api/clusters/"+cid+"/topology/policies/"+pid, bytes.NewReader(body))
		request.Header.Set("Content-Type", "application/json")
		response := httptest.NewRecorder()
		s.policyDelete(response, request, user)
		return response
	}
	if response := call(other, name, revision); response.Code != 404 {
		t.Fatal("foreign deletion allowed", response.Code)
	}
	if response := call(owner, name+" wrong", revision); response.Code != 400 {
		t.Fatal("wrong confirmation allowed", response.Code)
	}
	if response := call(owner, name, revision+1); response.Code != 409 {
		t.Fatal("stale deletion allowed", response.Code)
	}
	operation, release, err := shardActivity(ctx, s.db, collection)
	if err != nil {
		t.Fatal(err)
	}
	finished := make(chan *httptest.ResponseRecorder, 1)
	go func() { finished <- call(owner, name, revision) }()
	select {
	case <-operation.Done():
	case <-time.After(5 * time.Second):
		release()
		t.Fatal("live work did not receive cancellation")
	}
	select {
	case result := <-finished:
		release()
		t.Fatal("deleted before admitted work drained", result.Code)
	default:
	}
	if _, done, err := shardActivity(ctx, s.db, collection); err == nil {
		done()
		release()
		t.Fatal("new work admitted after stopping")
	}
	release()
	select {
	case result := <-finished:
		if result.Code != 200 {
			t.Fatal("safe deletion failed", result.Code, result.Body.String())
		}
	case <-time.After(10 * time.Second):
		t.Fatal("deletion did not drain")
	}
	var exists bool
	if s.db.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM pollybase_policy_stops WHERE cluster_id=$1 AND policy_id=$2)", cid, pid).Scan(&exists) != nil || !exists {
		t.Fatal("durable stop missing")
	}
}
