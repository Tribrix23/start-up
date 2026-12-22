package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"pollybase/backend/internal/sharding"
	"testing"
)

func exercisePartitionStrategies(t *testing.T, ctx context.Context, svc *server, cid, owner string, nodes []string, call func(string, string, any, string) *httptest.ResponseRecorder) {
	t.Helper()
	for _, strategy := range []string{"range", "time"} {
		t.Run("partition-"+strategy, func(t *testing.T) {
			rt := svc.shardRuntime(cid, owner)
			settings := &topologyPolicySettings{Strategy: strategy, Key: "part", Shards: 2}
			column, values := "numeric NOT NULL", "12,13"
			arrayType := "numeric"
			if strategy == "range" {
				settings.RangeBoundaries = "100,1000"
			} else {
				settings.TimeInterval = "day"
				column = "timestamptz NOT NULL"
				arrayType = "timestamptz"
				values = "'2026-12-22T00:30:00Z','2026-12-21T19:30:00-05:00'"
			}
			conn, err := rt.open(ctx, nodes[0])
			if err != nil {
				t.Fatal(err)
			}
			table := "partition_" + strategy
			_, err = conn.Exec(ctx, "CREATE TABLE "+table+"(id integer PRIMARY KEY,part "+column+");INSERT INTO "+table+" SELECT row_number() OVER(),v FROM unnest(ARRAY["+values+"]::"+arrayType+"[])v")
			closeShard(conn)
			if err != nil {
				t.Fatal(err)
			}
			var raw []byte
			var graph topologyGraph
			if err = svc.db.QueryRow(ctx, "SELECT graph FROM pollybase_cluster_topologies WHERE cluster_id=$1", cid).Scan(&raw); err != nil {
				t.Fatal(err)
			}
			if err = json.Unmarshal(raw, &graph); err != nil {
				t.Fatal(err)
			}
			policy := id()
			graph.Edges = append(graph.Edges, topologyEdge{ID: policy, Source: nodes[0], Target: nodes[1], Type: "sharding", Name: strategy, Settings: settings})
			raw, _ = json.Marshal(graph)
			if _, err = svc.db.Exec(ctx, "UPDATE pollybase_cluster_topologies SET graph=$2 WHERE cluster_id=$1", cid, raw); err != nil {
				t.Fatal(err)
			}
			response := call("POST", "", map[string]any{"policyId": policy, "name": "partition-" + strategy, "nodes": nodes[:2], "copies": 1, "source": map[string]any{"sourceId": nodes[0], "schema": "public", "table": table, "key": "id", "mode": "snapshot"}}, "")
			if response.Code != 201 {
				t.Fatal(response.Code, response.Body.String())
			}
			var result struct{ ID string }
			if err = json.Unmarshal(response.Body.Bytes(), &result); err != nil {
				t.Fatal(err)
			}
			var config sharding.PartitionConfig
			if err = svc.db.QueryRow(ctx, "SELECT partition_config FROM pollybase_shard_collections WHERE id=$1", result.ID).Scan(&raw); err != nil {
				t.Fatal(err)
			}
			if json.Unmarshal(raw, &config) != nil || !samePartition(config, policyPartition(settings)) {
				t.Fatal("partition settings not persisted")
			}
			changed := *settings
			if strategy == "range" {
				changed.RangeBoundaries = "50,1000"
			} else {
				changed.TimeInterval = "month"
			}
			locked := topologyGraph{Revision: graph.Revision, Positions: graph.Positions, Edges: []topologyEdge{{ID: policy, Source: nodes[0], Target: nodes[1], Type: "sharding", Name: strategy, Settings: &changed}}}
			lockedJSON, _ := json.Marshal(locked)
			request := httptest.NewRequest("PUT", "/api/clusters/"+cid+"/topology", bytes.NewReader(lockedJSON))
			request.Header.Set("Content-Type", "application/json")
			lockedResponse := httptest.NewRecorder()
			svc.clusterTopology(lockedResponse, request, owner)
			if lockedResponse.Code != 409 {
				t.Fatal("live partition configuration was mutable", lockedResponse.Code, lockedResponse.Body.String())
			}
			var job string
			var spec shardImportSpec
			if err = svc.db.QueryRow(ctx, "SELECT id,source_id,schema_name,table_name,key_column,source_oid FROM pollybase_shard_imports WHERE collection_id=$1", result.ID).Scan(&job, &spec.SourceID, &spec.Schema, &spec.Table, &spec.Key, &spec.OID); err != nil {
				t.Fatal(err)
			}
			lease := id()
			if _, err = svc.db.Exec(ctx, "UPDATE pollybase_shard_imports SET state='running',lease_token=$2,lease_until=now()+interval '5 minutes' WHERE id=$1", job, lease); err != nil {
				t.Fatal(err)
			}
			if err = svc.executeShardImport(ctx, cid, owner, result.ID, job, lease, spec); err != nil {
				t.Fatal("partition import", err)
			}
			var first, second int
			if err = svc.db.QueryRow(ctx, "SELECT bucket FROM pollybase_shard_heads WHERE collection_id=$1 AND record_key='1'", result.ID).Scan(&first); err != nil {
				t.Fatal(err)
			}
			if err = svc.db.QueryRow(ctx, "SELECT bucket FROM pollybase_shard_heads WHERE collection_id=$1 AND record_key='2'", result.ID).Scan(&second); err != nil || first != second {
				t.Fatal("import grouping", first, second, err)
			}
			partition := "14"
			if strategy == "time" {
				partition = "2026-12-22T15:00:00Z"
			}
			response = call("PUT", "/"+result.ID+"/records/api", map[string]any{"document": map[string]any{"part": partition}}, "partition-api-"+strategy)
			if response.Code != 200 {
				t.Fatal("API placement", response.Code, response.Body.String())
			}
			var routed struct{ Bucket int }
			_ = json.Unmarshal(response.Body.Bytes(), &routed)
			if routed.Bucket != first {
				t.Fatal("import and API use different routing", routed.Bucket, first)
			}
			response = call("GET", "/"+result.ID+"/records/api", nil, "")
			if response.Code != 200 {
				t.Fatal("read failed", response.Code)
			}
			response = call("PUT", "/"+result.ID+"/records/invalid", map[string]any{"document": map[string]any{"part": "invalid"}}, fmt.Sprint("invalid-part-", strategy))
			if response.Code != 409 {
				t.Fatal("invalid partition accepted", response.Code, response.Body.String())
			}
		})
	}
}
