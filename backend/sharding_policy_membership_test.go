package main

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http/httptest"
	"testing"
)

func TestPolicyMembershipExpansion(t *testing.T) {
	original := topologyEdge{Source: "a", Target: "b"}
	if !policyKeepsMembers(original, topologyEdge{Source: "a", Target: "b", Targets: []string{"c"}}) {
		t.Fatal("safe live expansion rejected")
	}
	if policyKeepsMembers(original, topologyEdge{Source: "a", Target: "c"}) {
		t.Fatal("live connection cut accepted")
	}
}

// Integration fixtures intentionally seed overlapping policy definitions that
// the normal editor does not create. The first single-policy fixture exercises
// the real topology PUT; later multi-policy fixtures update their seed directly.
func wireShardTestDatabase(t *testing.T, ctx context.Context, s *server, cid, policy, node string) topologyGraph {
	t.Helper()
	var raw []byte
	var revision int64
	var owner string
	if e := s.db.QueryRow(ctx, "SELECT t.graph,t.revision,c.user_id FROM pollybase_cluster_topologies t JOIN pollybase_clusters c ON c.id=t.cluster_id WHERE t.cluster_id=$1", cid).Scan(&raw, &revision, &owner); e != nil {
		t.Fatal(e)
	}
	var graph topologyGraph
	if json.Unmarshal(raw, &graph) != nil {
		t.Fatal("invalid fixture graph")
	}
	graph.Revision = revision
	found := false
	for i := range graph.Edges {
		if graph.Edges[i].ID == policy {
			graph.Edges[i].Targets = uniqueNodes(append(graph.Edges[i].Targets, node))
			found = true
		}
	}
	if !found {
		t.Fatal("fixture policy missing")
	}
	raw, _ = json.Marshal(graph)
	if len(graph.Edges) == 1 {
		r := httptest.NewRequest("PUT", "/api/clusters/"+cid+"/topology", bytes.NewReader(raw))
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		s.clusterTopology(w, r, owner)
		if w.Code != 200 {
			t.Fatal("live policy expansion", w.Code, w.Body.String())
		}
		if json.Unmarshal(w.Body.Bytes(), &graph) != nil {
			t.Fatal("invalid saved fixture graph")
		}
	} else {
		if e := s.db.QueryRow(ctx, "UPDATE pollybase_cluster_topologies SET graph=$2,revision=revision+1 WHERE cluster_id=$1 RETURNING revision", cid, raw).Scan(&graph.Revision); e != nil {
			t.Fatal(e)
		}
	}
	return graph
}
