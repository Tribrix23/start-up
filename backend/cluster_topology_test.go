package main

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/jackc/pgx/v5/pgxpool"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func TestTopologyValidation(t *testing.T) {
	a, b := id(), id()
	nodes := map[string]string{a: "supabase", b: "neon"}
	edge := topologyEdge{ID: id(), Source: a, Target: b, Type: "replication", Name: "Replica draft"}
	graph := topologyGraph{Positions: map[string]topologyPoint{a: {X: 80, Y: 80}}, Edges: []topologyEdge{edge}}
	if err := validateTopology(graph, nodes); err != nil {
		t.Fatal(err)
	}
	graph.Positions[a] = topologyPoint{X: -8000, Y: 24000}
	if err := validateTopology(graph, nodes); err != nil {
		t.Fatal("camera world coordinates rejected", err)
	}
	graph.Edges[0].Position = &topologyPoint{X: -240, Y: 800}
	if err := validateTopology(graph, nodes); err != nil {
		t.Fatal("policy card position rejected", err)
	}
	tests := []struct {
		name string
		edit func(*topologyGraph)
	}{
		{"foreign node", func(g *topologyGraph) { g.Edges[0].Target = id() }},
		{"self link", func(g *topologyGraph) { g.Edges[0].Target = a }},
		{"invalid type", func(g *topologyGraph) { g.Edges[0].Type = "execute" }},
		{"duplicate", func(g *topologyGraph) { copy := g.Edges[0]; copy.ID = id(); g.Edges = append(g.Edges, copy) }},
		{"cycle", func(g *topologyGraph) {
			g.Edges = append(g.Edges, topologyEdge{ID: id(), Source: b, Target: a, Type: "replication", Name: "Back"})
		}},
		{"invalid port", func(g *topologyGraph) { g.Edges[0].Ports = &topologyPorts{Source: "middle"} }},
		{"foreign target port", func(g *topologyGraph) { g.Edges[0].Ports = &topologyPorts{Targets: map[string]string{id(): "left"}} }},
		{"invalid policy position", func(g *topologyGraph) { g.Edges[0].Position = &topologyPoint{X: 1000001, Y: 0} }},
		{"out of bounds", func(g *topologyGraph) { g.Positions[a] = topologyPoint{X: -1000001, Y: 0} }},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			copy := topologyGraph{Positions: map[string]topologyPoint{a: {X: 80, Y: 80}}, Edges: []topologyEdge{edge}}
			test.edit(&copy)
			if validateTopology(copy, nodes) == nil {
				t.Fatal("invalid topology accepted")
			}
		})
	}
	third := id()
	nodes[third] = "supabase"
	multi := topologyGraph{Positions: map[string]topologyPoint{}, Edges: []topologyEdge{{ID: id(), Source: a, Target: b, Targets: []string{b, third}, Type: "sharding", Name: "Multi", Settings: &topologyPolicySettings{Strategy: "hash", Key: "tenant_id", Shards: 99}}}}
	if err := validateTopology(multi, nodes); err != nil || multi.Edges[0].Settings.Shards != 3 {
		t.Fatal("automatic connected database count", err)
	}
	multi.Edges[0].Targets = append(multi.Edges[0].Targets, id())
	if validateTopology(multi, nodes) == nil {
		t.Fatal("foreign policy target accepted")
	}
	nodes[b] = "mongo"
	if validateTopology(graph, nodes) == nil {
		t.Fatal("incompatible engines accepted")
	}
}

func TestTopologyPersistence(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	admin, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer admin.Close()
	schema := "pollybase_topology_test_" + strings.ReplaceAll(id(), "-", "")
	if _, err = admin.Exec(ctx, "CREATE SCHEMA "+schema); err != nil {
		t.Fatal(err)
	}
	defer admin.Exec(ctx, "DROP SCHEMA "+schema+" CASCADE")
	config, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	config.ConnConfig.RuntimeParams["search_path"] = schema
	db, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err = db.Exec(ctx, schemaSQL); err != nil {
		t.Fatal(err)
	}
	svc := &server{db, "http://localhost:3000", make(chan struct{}, 2)}
	owner, other, cid, a, b := id(), id(), id(), id(), id()
	for _, user := range []string{owner, other} {
		if _, err = db.Exec(ctx, "INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,'unused')", user, user+"@example.invalid"); err != nil {
			t.Fatal(err)
		}
	}
	if _, err = db.Exec(ctx, "INSERT INTO pollybase_clusters(id,user_id,name,plan,password_hash,topology,audience) VALUES($1,$2,'fixture','Developer','unused','Custom','Personal')", cid, owner); err != nil {
		t.Fatal(err)
	}
	for i, node := range []string{a, b} {
		if _, err = db.Exec(ctx, "INSERT INTO pollybase_database_connections(id,cluster_id,user_id,name,adapter,host,database_name,credentials) VALUES($1,$2,$3,$4,'supabase','fixture.invalid','fixture',$5)", node, cid, owner, []string{"first", "second"}[i], []byte("fixture")); err != nil {
			t.Fatal(err)
		}
	}
	call := func(method, user string, body any) *httptest.ResponseRecorder {
		encoded, _ := json.Marshal(body)
		r := httptest.NewRequest(method, "/api/clusters/"+cid+"/topology", bytes.NewReader(encoded))
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		if !svc.clusterTopology(w, r, user) {
			t.Fatal("route not handled")
		}
		return w
	}
	first := call("GET", owner, nil)
	var graph topologyGraph
	if first.Code != 200 || json.Unmarshal(first.Body.Bytes(), &graph) != nil || graph.Revision != 0 || graph.Edges == nil {
		t.Fatal("initial graph", first.Code, first.Body.String())
	}
	graph.Positions[a] = topologyPoint{X: 120, Y: 220}
	graph.Edges = []topologyEdge{{ID: id(), Source: a, Target: b, Type: "routing", Name: "Routing draft", Ports: &topologyPorts{Source: "left", Input: "right", Output: "left", Targets: map[string]string{b: "right"}}, Position: &topologyPoint{X: -320, Y: 440}}}
	result := call("PUT", owner, graph)
	if result.Code != 200 {
		t.Fatal("save", result.Code, result.Body.String())
	}
	if call("PUT", owner, graph).Code != 409 {
		t.Fatal("stale revision overwritten")
	}
	if call("GET", other, nil).Code != 404 || call("PUT", other, graph).Code != 404 {
		t.Fatal("owner isolation failed")
	}
	loaded := call("GET", owner, nil)
	if json.Unmarshal(loaded.Body.Bytes(), &graph) != nil || graph.Revision != 1 || graph.Positions[a].Y != 220 || len(graph.Edges) != 1 || graph.Edges[0].Position == nil || graph.Edges[0].Position.X != -320 || graph.Edges[0].Position.Y != 440 || graph.Edges[0].Ports == nil || graph.Edges[0].Ports.Source != "left" || graph.Edges[0].Ports.Targets[b] != "right" {
		t.Fatal("saved graph did not round trip")
	}
	bad := graph
	bad.Edges = []topologyEdge{{ID: id(), Source: a, Target: id(), Type: "routing", Name: "Foreign"}}
	if call("PUT", owner, bad).Code != 400 {
		t.Fatal("foreign node accepted")
	}
	if _, err = db.Exec(ctx, "DELETE FROM pollybase_database_connections WHERE id=$1", b); err != nil {
		t.Fatal(err)
	}
	pruned := call("GET", owner, nil)
	if json.Unmarshal(pruned.Body.Bytes(), &graph) != nil || len(graph.Edges) != 0 {
		t.Fatal("disconnected links not pruned")
	}
	graph.Edges = []topologyEdge{{ID: id(), Draft: true, Type: "sharding", Name: "Policy", Position: &topologyPoint{X: 400, Y: 300}, Settings: &topologyPolicySettings{Strategy: "hash", Key: "tenant_id", Shards: 2}}}
	if response := call("PUT", owner, graph); response.Code != 200 {
		t.Fatal("detached draft save", response.Code, response.Body.String())
	}
	response := call("GET", owner, nil)
	if json.Unmarshal(response.Body.Bytes(), &graph) != nil || len(graph.Edges) != 1 || !graph.Edges[0].Draft || graph.Edges[0].Source != "" || graph.Edges[0].Target != "" {
		t.Fatal("detached draft lost on reload", response.Body.String())
	}
	graph.Edges[0].Source = a
	if response := call("PUT", owner, graph); response.Code != 200 {
		t.Fatal("partial draft save", response.Code, response.Body.String())
	}
	response = call("GET", owner, nil)
	if json.Unmarshal(response.Body.Bytes(), &graph) != nil || len(graph.Edges) != 1 || graph.Edges[0].Source != a {
		t.Fatal("partial draft lost on reload", response.Body.String())
	}
	if _, err = db.Exec(ctx, "DELETE FROM pollybase_clusters WHERE id=$1", cid); err != nil {
		t.Fatal(err)
	}
	var count int
	if err = db.QueryRow(ctx, "SELECT count(*) FROM pollybase_cluster_topologies").Scan(&count); err != nil || count != 0 {
		t.Fatal("cluster deletion did not cascade")
	}
}

func policyWeight(value int) *int { return &value }

func TestPolicySettings(t *testing.T) {
	cases := []struct {
		kind     string
		settings topologyPolicySettings
	}{
		{"sharding", topologyPolicySettings{Strategy: "hash", Key: "tenant_id", Shards: 8}},
		{"sharding", topologyPolicySettings{Strategy: "range", Key: "id", Shards: 2, RangeBoundaries: "100, 1000"}},
		{"sharding", topologyPolicySettings{Strategy: "time", Key: "created_at", Shards: 2, TimeInterval: "month"}},
		{"replication", topologyPolicySettings{Mode: "asynchronous"}},
		{"routing", topologyPolicySettings{Strategy: "read-preferred", ReadWeight: policyWeight(80)}},
		{"resilience", topologyPolicySettings{Mode: "manual", IntervalSeconds: 30, FailureThreshold: 3}},
	}
	for _, value := range cases {
		if err := validatePolicySettings(value.kind, &value.settings); err != nil {
			t.Fatalf("valid %s: %v", value.kind, err)
		}
	}
	invalid := []struct {
		kind     string
		settings topologyPolicySettings
	}{
		{"sharding", topologyPolicySettings{Strategy: "hash", Key: "", Shards: 2}},
		{"sharding", topologyPolicySettings{Strategy: "range", Key: "id", Shards: 2}},
		{"sharding", topologyPolicySettings{Strategy: "range", Key: "id", Shards: 2, RangeBoundaries: "10,1"}},
		{"sharding", topologyPolicySettings{Strategy: "time", Key: "created_at", Shards: 2, TimeInterval: "invalid"}},
		{"sharding", topologyPolicySettings{Strategy: "hash", Key: "id", Shards: 129}},
		{"routing", topologyPolicySettings{Strategy: "read-preferred", ReadWeight: policyWeight(101)}},
		{"routing", topologyPolicySettings{Strategy: "round-robin", Key: "irrelevant"}},
		{"replication", topologyPolicySettings{Mode: "unrecognized"}},
		{"resilience", topologyPolicySettings{Mode: "automatic", IntervalSeconds: 1, FailureThreshold: 0}},
	}
	for _, value := range invalid {
		if validatePolicySettings(value.kind, &value.settings) == nil {
			t.Fatalf("invalid %s settings accepted", value.kind)
		}
	}
}

func TestZeroRoutingWeightRoundTrip(t *testing.T) {
	settings := topologyPolicySettings{Strategy: "primary-only", ReadWeight: policyWeight(0)}
	encoded, err := json.Marshal(settings)
	if err != nil {
		t.Fatal(err)
	}
	var loaded topologyPolicySettings
	if err = json.Unmarshal(encoded, &loaded); err != nil || loaded.ReadWeight == nil || *loaded.ReadWeight != 0 {
		t.Fatal("zero routing weight lost")
	}
	if err = validatePolicySettings("routing", &loaded); err != nil {
		t.Fatal(err)
	}
}
