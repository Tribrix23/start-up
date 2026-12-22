package main

import (
	"context"
	"encoding/json"
	"errors"
	"github.com/jackc/pgx/v5"
)

var errShardPolicyMembership = errors.New("every shard must be connected to this policy in Topology")

func policyKeepsMembers(before, after topologyEdge) bool {
	next := policyMembers(after)
	for node := range policyMembers(before) {
		if !next[node] {
			return false
		}
	}
	return true
}

func validateShardPolicyMembership(ctx context.Context, db interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, collection string, nodes []string) (string, error) {
	var cid, pid string
	var raw []byte
	var stopped bool
	e := db.QueryRow(ctx, `SELECT c.cluster_id,c.policy_id,t.graph,EXISTS(SELECT 1 FROM pollybase_policy_stops p WHERE p.cluster_id=c.cluster_id AND p.policy_id=c.policy_id) FROM pollybase_shard_collections c JOIN pollybase_cluster_topologies t ON t.cluster_id=c.cluster_id WHERE c.id=$1`, collection).Scan(&cid, &pid, &raw, &stopped)
	if e != nil {
		return "", e
	}
	if stopped {
		return "", errors.New("policy is stopped or stopping")
	}
	var graph topologyGraph
	if json.Unmarshal(raw, &graph) != nil {
		return "", errors.New("saved policy unavailable")
	}
	for _, edge := range graph.Edges {
		if edge.ID == pid && edge.Type == "sharding" && !edge.Draft {
			connected := policyMembers(edge)
			for _, node := range nodes {
				if !connected[node] {
					return "", errShardPolicyMembership
				}
			}
			return cid, nil
		}
	}
	return "", errShardPolicyMembership
}
