package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
)

func exerciseOnlineImport(t *testing.T, ctx context.Context, s *server, cid, user string, nodes []string, call func(string, string, any, string) *httptest.ResponseRecorder) {
	t.Helper()
	rt := s.shardRuntime(cid, user)
	conn, err := rt.open(ctx, nodes[0])
	if err != nil {
		t.Fatal(err)
	}
	_, err = conn.Exec(ctx, "CREATE TABLE public.online_data(id int PRIMARY KEY,value text); INSERT INTO online_data SELECT i,'baseline' FROM generate_series(1,64) i")
	closeShard(conn)
	if err != nil {
		t.Fatal(err)
	}
	var raw []byte
	if err = s.db.QueryRow(ctx, "SELECT graph FROM pollybase_cluster_topologies WHERE cluster_id=$1", cid).Scan(&raw); err != nil {
		t.Fatal(err)
	}
	var graph topologyGraph
	_ = json.Unmarshal(raw, &graph)
	policy := id()
	graph.Edges = append(graph.Edges, topologyEdge{ID: policy, Source: nodes[0], Target: nodes[1], Type: "sharding", Name: "Online source"})
	raw, _ = json.Marshal(graph)
	if _, err = s.db.Exec(ctx, "UPDATE pollybase_cluster_topologies SET graph=$2 WHERE cluster_id=$1", cid, raw); err != nil {
		t.Fatal(err)
	}
	input := map[string]any{"policyId": policy, "name": "online-source", "nodes": nodes[:2], "copies": 1, "source": map[string]any{"sourceId": nodes[0], "schema": "public", "table": "online_data", "key": "id", "mode": "online"}}
	denied := call("POST", "", input, "")
	if denied.Code != 400 {
		t.Fatal("online capture needs explicit confirmation", denied.Code, denied.Body.String())
	}
	input["source"].(map[string]any)["confirmOnline"] = true
	created := call("POST", "", input, "")
	if created.Code != 201 {
		t.Fatal("online create", created.Code, created.Body.String())
	}
	var result struct{ ID string }
	_ = json.Unmarshal(created.Body.Bytes(), &result)
	collection := result.ID
	var job string
	var spec shardImportSpec
	if err = s.db.QueryRow(ctx, "SELECT id,source_id,schema_name,table_name,key_column,source_oid,mode FROM pollybase_shard_imports WHERE collection_id=$1", collection).Scan(&job, &spec.SourceID, &spec.Schema, &spec.Table, &spec.Key, &spec.OID, &spec.Mode); err != nil {
		t.Fatal(err)
	}
	token := id()
	if _, err = s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET state='running',lease_token=$2,lease_until=now()+interval '5 minutes' WHERE id=$1", job, token); err != nil {
		t.Fatal(err)
	}
	if phase, err := s.ensureOnlineSource(ctx, rt, collection, spec); err != nil || phase != "source" {
		t.Fatal("online prepare", phase, err)
	}
	if _, err = s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET capture_ready=true,phase='copying' WHERE id=$1", job); err != nil {
		t.Fatal(err)
	}
	path := "/" + collection + "/records/"
	original := call("GET", path+"1", nil, "")
	if original.Code != 200 || !bytes.Contains(original.Body.Bytes(), []byte("baseline")) {
		t.Fatal("source reads before copy", original.Code, original.Body.String())
	}
	update := map[string]any{"document": map[string]any{"id": 1, "value": "api-before-copy"}}
	first := call("PUT", path+"1", update, "online-source-write-1")
	if first.Code != 200 {
		t.Fatal("source write", first.Code, first.Body.String())
	}
	again := call("PUT", path+"1", update, "online-source-write-1")
	if !sameOnlineResponse(first.Body.Bytes(), again.Body.Bytes()) {
		t.Fatal("source retry changed response", again.Body.String())
	}
	sourceQuery := call("POST", "/"+collection+"/query", map[string]any{"where": map[string]any{"value": "api-before-copy"}, "limit": 5}, "")
	if sourceQuery.Code != 200 || !bytes.Contains(sourceQuery.Body.Bytes(), []byte("api-before-copy")) {
		t.Fatal("source query", sourceQuery.Code, sourceQuery.Body.String())
	}
	listing := call("GET", "/"+collection+"/records?limit=5", nil, "")
	if listing.Code != 200 {
		t.Fatal("source list", listing.Body.String())
	}
	updates := make(chan error, 1)
	go func() {
		for n := 0; n < 12; n++ {
			response := call("PUT", path+"3", map[string]any{"document": map[string]any{"id": 3, "value": fmt.Sprintf("concurrent-%d", n)}}, fmt.Sprintf("online-concurrent-%d", n))
			if response.Code != 200 {
				updates <- fmt.Errorf("%d: %s", response.Code, response.Body.String())
				return
			}
			time.Sleep(5 * time.Millisecond)
		}
		updates <- nil
	}()
	if err = s.executeShardSnapshot(ctx, cid, user, collection, job, token, spec); err != nil {
		t.Fatal("online snapshot", err)
	}
	if err = <-updates; err != nil {
		t.Fatal("users during copy", err)
	}
	removed := call("DELETE", path+"2", nil, "online-delete-during-copy")
	if removed.Code != 200 {
		t.Fatal("source delete", removed.Code, removed.Body.String())
	}
	conn, err = rt.open(ctx, nodes[0])
	if err != nil {
		t.Fatal(err)
	}
	if _, err = conn.Exec(ctx, "UPDATE online_data SET value='direct-after-copy' WHERE id=1; INSERT INTO online_data VALUES(65,'direct-insert')"); err != nil {
		t.Fatal("captured external writes", err)
	}
	if _, err = conn.Exec(ctx, "UPDATE online_data SET id=100 WHERE id=3"); err == nil {
		t.Fatal("primary-key mutation was allowed during migration")
	}
	if _, err = conn.Exec(ctx, "TRUNCATE online_data"); err == nil {
		t.Fatal("unlogged truncate was allowed")
	}
	rollback, err := conn.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = rollback.Exec(ctx, "INSERT INTO online_data VALUES(66,'rolled-back')"); err != nil {
		t.Fatal(err)
	}
	rollbackOnline(rollback)
	closeShard(conn)
	for {
		n, err := s.replayOnlineBatch(ctx, rt, collection, spec)
		if err != nil {
			t.Fatal("online replay", err)
		}
		if n == 0 {
			break
		}
	}
	// Replaying an already-copied old journal must never replace a newer row.
	conn, err = rt.open(ctx, nodes[0])
	if err != nil {
		t.Fatal(err)
	}
	if _, err = conn.Exec(ctx, "UPDATE pollybase_shards.online_events SET applied=false WHERE collection_id=$1", collection); err != nil {
		t.Fatal(err)
	}
	closeShard(conn)
	for {
		n, err := s.replayOnlineBatch(ctx, rt, collection, spec)
		if err != nil {
			t.Fatal("journal retry", err)
		}
		if n == 0 {
			break
		}
	}
	if _, err = s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET snapshot_complete=true WHERE id=$1", job); err != nil {
		t.Fatal(err)
	}
	if err = s.executeOnlineImport(ctx, cid, user, collection, job, token, spec); err != nil {
		t.Fatal("awaiting cutover", err)
	}
	var waiting bool
	if err = s.db.QueryRow(ctx, "SELECT state='queued' AND phase='awaiting_cutover' AND NOT cutover_requested FROM pollybase_shard_imports WHERE id=$1", job).Scan(&waiting); err != nil || !waiting {
		t.Fatal("migration switched without application handoff", err)
	}
	if denied := call("POST", "/"+collection+"/import/cutover", map[string]bool{"confirmTraffic": false}, ""); denied.Code != 400 {
		t.Fatal("unconfirmed cutover accepted", denied.Code)
	}
	if approved := call("POST", "/"+collection+"/import/cutover", map[string]bool{"confirmTraffic": true}, ""); approved.Code != 202 {
		t.Fatal("confirmed cutover", approved.Code, approved.Body.String())
	}
	token = id()
	if _, err = s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET state='running',lease_token=$2,lease_until=now()+interval '5 minutes' WHERE id=$1", job, token); err != nil {
		t.Fatal(err)
	}
	conn, err = rt.open(ctx, nodes[0])
	if err != nil {
		t.Fatal(err)
	}
	if _, err = conn.Exec(ctx, "UPDATE pollybase_shards.online_sources SET phase='fenced' WHERE collection_id=$1", collection); err != nil {
		t.Fatal(err)
	}
	if _, err = conn.Exec(ctx, "UPDATE online_data SET value='must-not-commit' WHERE id=1"); err == nil {
		t.Fatal("fence did not stop external writes")
	}
	closeShard(conn)
	// Simulate a process dying after its durable source fence and before cutover.
	fencedRead := call("GET", path+"1", nil, "")
	if fencedRead.Code != 200 || !bytes.Contains(fencedRead.Body.Bytes(), []byte("direct-after-copy")) {
		t.Fatal("fenced source read", fencedRead.Body.String())
	}
	paused, cancel := context.WithTimeout(ctx, 150*time.Millisecond)
	_, err = s.onlineSourceOperation(paused, rt, collection, spec, httptest.NewRequest("PUT", "/", strings.NewReader("")), []string{"api", "clusters", cid, "sharding", collection, "records", "1"}, onlineInput{request: "paused-write"})
	cancel()
	if err == nil {
		t.Fatal("fenced write was accepted")
	}
	if err = s.executeOnlineImport(ctx, cid, user, collection, job, token, spec); err != nil {
		t.Fatal("resumed cutover", err)
	}
	for key, value := range map[string]string{"1": "direct-after-copy", "3": "concurrent-11", "65": "direct-insert"} {
		response := call("GET", path+key, nil, "")
		if response.Code != 200 || !bytes.Contains(response.Body.Bytes(), []byte(value)) {
			t.Fatal("online data lost after switch", key, response.Code, response.Body.String())
		}
	}
	for _, key := range []string{"2", "66"} {
		response := call("GET", path+key, nil, "")
		if response.Code != 404 {
			t.Fatal("delete or rollback resurrected", key, response.Body.String())
		}
	}
	fresh := call("PUT", path+"1", map[string]any{"document": map[string]any{"id": 1, "value": "managed-newer"}}, "online-after-cutover")
	if fresh.Code != 200 {
		t.Fatal("managed write", fresh.Code, fresh.Body.String())
	}
	retried := call("PUT", path+"1", update, "online-source-write-1")
	if !sameOnlineResponse(first.Body.Bytes(), retried.Body.Bytes()) {
		t.Fatal("retry receipt did not survive switch", retried.Code, retried.Body.String())
	}
	read := call("GET", path+"1", nil, "")
	if !bytes.Contains(read.Body.Bytes(), []byte("managed-newer")) {
		t.Fatal("old source retry overwrote new data", read.Body.String())
	}
	t.Log("online import kept source reads/writes active, replayed changes/deletes, resumed a durable fence, and preserved retries across cutover")
	exerciseConfirmedOnlineCutover(t, ctx, s, cid, user, nodes, call)
}

func exerciseConfirmedOnlineCutover(t *testing.T, ctx context.Context, s *server, cid, user string, nodes []string, call func(string, string, any, string) *httptest.ResponseRecorder) {
	t.Helper()
	rt := s.shardRuntime(cid, user)
	conn, err := rt.open(ctx, nodes[0])
	if err != nil {
		t.Fatal(err)
	}
	_, err = conn.Exec(ctx, "CREATE TABLE public.online_confirmed(id int PRIMARY KEY,value text); INSERT INTO online_confirmed SELECT i,'ready' FROM generate_series(1,8) i")
	closeShard(conn)
	if err != nil {
		t.Fatal(err)
	}
	var raw []byte
	if err = s.db.QueryRow(ctx, "SELECT graph FROM pollybase_cluster_topologies WHERE cluster_id=$1", cid).Scan(&raw); err != nil {
		t.Fatal(err)
	}
	var graph topologyGraph
	_ = json.Unmarshal(raw, &graph)
	policy := id()
	graph.Edges = append(graph.Edges, topologyEdge{ID: policy, Source: nodes[0], Target: nodes[2], Type: "sharding", Name: "Confirmed online cutover"})
	raw, _ = json.Marshal(graph)
	if _, err = s.db.Exec(ctx, "UPDATE pollybase_cluster_topologies SET graph=$2 WHERE cluster_id=$1", cid, raw); err != nil {
		t.Fatal(err)
	}
	created := call("POST", "", map[string]any{"policyId": policy, "name": "online-confirmed", "nodes": []string{nodes[0], nodes[2]}, "copies": 1, "source": map[string]any{"sourceId": nodes[0], "schema": "public", "table": "online_confirmed", "key": "id", "mode": "online", "confirmOnline": true}}, "")
	if created.Code != 201 {
		t.Fatal("confirmed fixture create", created.Code, created.Body.String())
	}
	var result struct{ ID string }
	_ = json.Unmarshal(created.Body.Bytes(), &result)
	var job string
	var spec shardImportSpec
	if err = s.db.QueryRow(ctx, "SELECT id,source_id,schema_name,table_name,key_column,source_oid,mode FROM pollybase_shard_imports WHERE collection_id=$1", result.ID).Scan(&job, &spec.SourceID, &spec.Schema, &spec.Table, &spec.Key, &spec.OID, &spec.Mode); err != nil {
		t.Fatal(err)
	}
	claim := func() string {
		token := id()
		if _, err = s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET state='running',lease_token=$2,lease_until=now()+interval '5 minutes' WHERE id=$1", job, token); err != nil {
			t.Fatal(err)
		}
		return token
	}
	if err = s.executeOnlineImport(ctx, cid, user, result.ID, job, claim(), spec); err != nil {
		t.Fatal("normal online copy", err)
	}
	before := call("GET", "/"+result.ID+"/records/1", nil, "")
	if before.Code != 200 || !bytes.Contains(before.Body.Bytes(), []byte(`"owner":"source"`)) {
		t.Fatal("awaiting handoff lost source routing", before.Body.String())
	}
	approved := call("POST", "/"+result.ID+"/import/cutover", map[string]bool{"confirmTraffic": true}, "")
	if approved.Code != 202 {
		t.Fatal("confirm normal switch", approved.Body.String())
	}
	if err = s.executeOnlineImport(ctx, cid, user, result.ID, job, claim(), spec); err != nil {
		t.Fatal("normal confirmed switch", err)
	}
	after := call("GET", "/"+result.ID+"/records/1", nil, "")
	if after.Code != 200 || bytes.Contains(after.Body.Bytes(), []byte(`"owner":"source"`)) {
		t.Fatal("normal managed routing", after.Body.String())
	}
	conn, err = rt.open(ctx, nodes[0])
	if err != nil {
		t.Fatal(err)
	}
	_, err = conn.Exec(ctx, "UPDATE online_confirmed SET value='bypass' WHERE id=1")
	closeShard(conn)
	if err == nil {
		t.Fatal("source remained writable after confirmed cutover")
	}
	t.Log("normal worker copied, waited for the handoff, fenced source writes, and switched to managed reads")
	placement := call("GET", "/"+result.ID+"/placement", nil, "")
	if placement.Code != 200 {
		t.Fatal("physical storage inspector", placement.Code, placement.Body.String())
	}
	var physical struct {
		Table   string
		Members []struct {
			Status        string
			RoutedRecords int
			Storage       struct {
				Records int
				Samples []struct {
					Key      string
					Document map[string]any
				}
			}
		}
	}
	if json.Unmarshal(placement.Body.Bytes(), &physical) != nil || physical.Table != "pollybase_shards.records" || len(physical.Members) != 2 {
		t.Fatal("invalid physical storage report", placement.Body.String())
	}
	total := 0
	for _, member := range physical.Members {
		if member.Status != "connected" || member.Storage.Records != member.RoutedRecords {
			t.Fatal("physical member verification mismatch", placement.Body.String())
		}
		total += member.Storage.Records
		for _, sample := range member.Storage.Samples {
			if sample.Key == "" || sample.Document["value"] != "ready" {
				t.Fatal("storage samples did not come from actual records")
			}
		}
	}
	if total != 8 {
		t.Fatal("incorrect physical storage count", total)
	}
}

func sameOnlineResponse(a, b []byte) bool {
	ca, ea := canonicalShardDocument(a)
	cb, eb := canonicalShardDocument(b)
	return ea == nil && eb == nil && bytes.Equal(ca, cb)
}
