package sharding

import (
	"encoding/json"
	"fmt"
	"reflect"
	"testing"
)

func nodesForTest(count int) []Node {
	nodes := []Node{}
	for i := 0; i < count; i++ {
		key := fmt.Sprintf("db-%d", i)
		nodes = append(nodes, Node{key, key, "zone-" + key})
	}
	return nodes
}
func TestRendezvousMembershipAndRouting(t *testing.T) {
	nodes := nodesForTest(3)
	current, err := NewPlacement("fixed-placement-seed", 4096, nodes[:2], 1)
	if err != nil {
		t.Fatal(err)
	}
	before, _ := json.Marshal(current)
	plan, err := PrepareRebalance(current, nodes, 1)
	if err != nil {
		t.Fatal(err)
	}
	after, _ := json.Marshal(current)
	if string(before) != string(after) {
		t.Fatal("planning changed active ownership")
	}
	moved := 0
	for bucket, owners := range plan.TargetPlacement.Owners {
		if current.Owners[bucket][0] != owners[0] {
			moved++
			if owners[0] != nodes[2].ID {
				t.Fatal("addition moved an unaffected bucket between old nodes")
			}
		}
	}
	if moved < 900 || moved > 1800 {
		t.Fatal("unexpected deterministic distribution", moved)
	}
	for i := 0; i < 100; i++ {
		key := []byte(fmt.Sprint(i))
		route, err := current.Resolve(key)
		if err != nil {
			t.Fatal(err)
		}
		target, _ := plan.TargetPlacement.Resolve(key)
		if route.Bucket != target.Bucket {
			t.Fatal("membership changed key bucket")
		}
		if route.Primary == nodes[2].ID {
			t.Fatal("new membership redirected a read before cutover")
		}
	}
	reversed := []Node{nodes[2], nodes[0], nodes[1]}
	same, err := NewPlacement("fixed-placement-seed", 4096, reversed, 1)
	if err != nil || !reflect.DeepEqual(same.Owners, plan.TargetPlacement.Owners) {
		t.Fatal("input order changed placement")
	}
	removed, err := PrepareRebalance(plan.TargetPlacement, nodes[:2], 1)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(removed.TargetPlacement.Owners, current.Owners) {
		t.Fatal("removing the added node changed other ownership")
	}
	var restarted Manifest
	if json.Unmarshal(before, &restarted) != nil || restarted.Validate() != nil {
		t.Fatal("manifest did not survive restart")
	}
}
func TestMirrorAntiAffinityAndIdentity(t *testing.T) {
	nodes := nodesForTest(3)
	nodes[1].FailureDomain = nodes[0].FailureDomain
	m, err := NewPlacement("seed", 256, nodes, 2)
	if err != nil {
		t.Fatal(err)
	}
	for _, owners := range m.Owners {
		domains := map[string]bool{}
		for _, owner := range owners {
			for _, node := range nodes {
				if owner == node.ID {
					if domains[node.FailureDomain] {
						t.Fatal("mirrors share a failure domain")
					}
					domains[node.FailureDomain] = true
				}
			}
		}
	}
	nodes[2].StorageID = nodes[0].StorageID
	if _, err = NewPlacement("seed", 256, nodes, 2); err == nil {
		t.Fatal("physical database aliases accepted")
	}
	m.Owners[0] = []string{"missing", "db-0"}
	if m.Validate() == nil {
		t.Fatal("invalid owner accepted")
	}
	if _, err = BucketForKey("seed", 255, []byte("key")); err == nil {
		t.Fatal("invalid bucket count")
	}
}
