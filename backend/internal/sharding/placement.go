// Package sharding implements deterministic placement and non-activating rebalance
// plans. It does not execute queries, copy rows, or certify a safe cutover.
package sharding

import (
	"bytes"
	"crypto/sha256"
	"encoding/binary"
	"errors"
	"fmt"
	"math"
	"sort"
)

const Algorithm = "rendezvous-buckets-v1"
const DefaultBuckets = 4096
const maxNodes = 128

// Node identities must be established by an adapter. StorageID identifies the
// actual database, not its connection registration or hostname alias. Mirrors
// never share a FailureDomain (for example, a verified server/project identity).
type Node struct {
	ID            string `json:"id"`
	StorageID     string `json:"storageId"`
	FailureDomain string `json:"failureDomain"`
}

// Manifest is a complete ownership snapshot. Routing must use a durably active
// manifest, never the desired placement computed for a changing membership list.
// Copies includes the primary. Owners[bucket][0] is the authoritative primary;
// additional entries are intended mirrors, not automatically safe read replicas.
type Manifest struct {
	Algorithm   string     `json:"algorithm"`
	Version     uint64     `json:"version"`
	Seed        string     `json:"seed"`
	BucketCount int        `json:"bucketCount"`
	Copies      int        `json:"copies"`
	Nodes       []Node     `json:"nodes"`
	Owners      [][]string `json:"owners"`
}

type Transfer struct {
	Bucket int      `json:"bucket"`
	From   []string `json:"from"`
	To     []string `json:"to"`
}

// Plan is a proposal, not an active routing manifest. A separate migration
// coordinator must copy and catch up rows, fence writes, verify destinations,
// and durably change ownership before any reader uses TargetPlacement.
type Plan struct {
	BaseVersion     uint64     `json:"baseVersion"`
	TargetPlacement Manifest   `json:"targetPlacement"`
	Transfers       []Transfer `json:"transfers"`
}

type Route struct {
	Version uint64   `json:"version"`
	Bucket  int      `json:"bucket"`
	Primary string   `json:"primary"`
	Mirrors []string `json:"mirrors"`
}

func validateNodes(nodes []Node, copies int) error {
	if len(nodes) < 1 || len(nodes) > maxNodes || copies < 1 || copies > len(nodes) {
		return errors.New("invalid node count or copy count")
	}
	ids, storage, domains := map[string]bool{}, map[string]bool{}, map[string]bool{}
	for _, node := range nodes {
		if node.ID == "" || node.StorageID == "" || node.FailureDomain == "" || len(node.ID) > 256 || len(node.StorageID) > 256 || len(node.FailureDomain) > 256 || ids[node.ID] || storage[node.StorageID] {
			return errors.New("nodes need unique IDs, distinct physical databases, and verified failure domains")
		}
		ids[node.ID], storage[node.StorageID], domains[node.FailureDomain] = true, true, true
	}
	if len(domains) < copies {
		return errors.New("not enough independent failure domains for requested mirrors")
	}
	return nil
}

func validBuckets(count int) bool { return count >= 16 && count <= 65536 && count&(count-1) == 0 }

// Length-prefixing and domain separation make the placement format unambiguous.
// This uses an established hash as a deterministic mapper, not for credentials.
func digest(domain string, fields ...[]byte) [32]byte {
	h := sha256.New()
	h.Write([]byte(Algorithm + "\x00" + domain + "\x00"))
	var size [8]byte
	for _, field := range fields {
		binary.BigEndian.PutUint64(size[:], uint64(len(field)))
		h.Write(size[:])
		h.Write(field)
	}
	var result [32]byte
	copy(result[:], h.Sum(nil))
	return result
}

// BucketForKey maps canonical key bytes to a fixed bucket independently of membership.
func BucketForKey(seed string, count int, key []byte) (int, error) {
	if seed == "" || len(seed) > 256 || !validBuckets(count) || len(key) == 0 || len(key) > 65536 {
		return 0, errors.New("invalid placement seed, bucket count, or canonical shard key")
	}
	sum := digest("key", []byte(seed), key)
	return int(binary.BigEndian.Uint64(sum[:8]) & uint64(count-1)), nil
}

type candidate struct {
	node  Node
	score [32]byte
}

func placement(seed string, count int, nodes []Node, copies int) [][]string {
	owners := make([][]string, count)
	for bucket := 0; bucket < count; bucket++ {
		var encoded [8]byte
		binary.BigEndian.PutUint64(encoded[:], uint64(bucket))
		scores := make([]candidate, len(nodes))
		for index, node := range nodes {
			scores[index] = candidate{node, digest("placement", []byte(seed), encoded[:], []byte(node.ID))}
		}
		sort.Slice(scores, func(i, j int) bool {
			comparison := bytes.Compare(scores[i].score[:], scores[j].score[:])
			if comparison == 0 {
				return scores[i].node.ID < scores[j].node.ID
			}
			return comparison > 0
		})
		domains := map[string]bool{}
		owners[bucket] = make([]string, 0, copies)
		for _, value := range scores {
			if !domains[value.node.FailureDomain] {
				owners[bucket] = append(owners[bucket], value.node.ID)
				domains[value.node.FailureDomain] = true
			}
			if len(owners[bucket]) == copies {
				break
			}
		}
	}
	return owners
}

// NewPlacement creates a desired initial layout. Existing data cannot be routed
// by it until initial import has completed. For existing single-database data,
// use SourceManifest first, then prepare a rebalance from that authoritative map.
func NewPlacement(seed string, count int, nodes []Node, copies int) (Manifest, error) {
	if seed == "" || len(seed) > 256 || !validBuckets(count) {
		return Manifest{}, errors.New("invalid immutable seed or bucket count")
	}
	if err := validateNodes(nodes, copies); err != nil {
		return Manifest{}, err
	}
	snapshot := append([]Node(nil), nodes...)
	sort.Slice(snapshot, func(i, j int) bool { return snapshot[i].ID < snapshot[j].ID })
	return Manifest{Algorithm: Algorithm, Version: 1, Seed: seed, BucketCount: count, Copies: copies, Nodes: snapshot, Owners: placement(seed, count, snapshot, copies)}, nil
}

// SourceManifest records that every existing key is currently owned by source.
// It does not infer that data has already been distributed using a new hash.
func SourceManifest(seed string, count int, source Node) (Manifest, error) {
	return NewPlacement(seed, count, []Node{source}, 1)
}

func (m Manifest) Validate() error {
	if m.Algorithm != Algorithm || m.Version == 0 || m.Seed == "" || len(m.Seed) > 256 || !validBuckets(m.BucketCount) || len(m.Owners) != m.BucketCount {
		return errors.New("invalid manifest format, version, or bucket count")
	}
	if err := validateNodes(m.Nodes, m.Copies); err != nil {
		return err
	}
	nodes := map[string]Node{}
	for _, node := range m.Nodes {
		nodes[node.ID] = node
	}
	for bucket, owners := range m.Owners {
		if len(owners) != m.Copies {
			return fmt.Errorf("bucket %d has the wrong copy count", bucket)
		}
		seen, domains := map[string]bool{}, map[string]bool{}
		for _, id := range owners {
			node, ok := nodes[id]
			if !ok || seen[id] || domains[node.FailureDomain] {
				return fmt.Errorf("bucket %d has invalid or collocated owners", bucket)
			}
			seen[id], domains[node.FailureDomain] = true, true
		}
	}
	return nil
}

// PrepareRebalance preserves the immutable key-to-bucket mapping and proposes
// minimal primary movement using rendezvous placement. Current remains unchanged.
func PrepareRebalance(current Manifest, nodes []Node, copies int) (Plan, error) {
	if err := current.Validate(); err != nil {
		return Plan{}, err
	}
	if current.Version == math.MaxUint64 {
		return Plan{}, errors.New("manifest version exhausted")
	}
	// A stable node ID must never silently start referring to different storage.
	for _, old := range current.Nodes {
		for _, next := range nodes {
			if old.ID == next.ID && (old.StorageID != next.StorageID || old.FailureDomain != next.FailureDomain) {
				return Plan{}, errors.New("a stable node ID cannot change storage or failure-domain identity")
			}
		}
	}
	target, err := NewPlacement(current.Seed, current.BucketCount, nodes, copies)
	if err != nil {
		return Plan{}, err
	}
	target.Version = current.Version + 1
	transfers := make([]Transfer, 0)
	for bucket, owners := range target.Owners {
		from := current.Owners[bucket]
		same := len(from) == len(owners)
		if same {
			for index := range owners {
				if from[index] != owners[index] {
					same = false
					break
				}
			}
		}
		if !same {
			transfers = append(transfers, Transfer{bucket, append([]string(nil), from...), append([]string(nil), owners...)})
		}
	}
	return Plan{current.Version, target, transfers}, nil
}

// Resolve validates and routes against the supplied active ownership snapshot.
// Membership changes alone never redirect reads. Cache a validated immutable
// snapshot in a real router; this reference method prioritizes validation.
func (m Manifest) Resolve(key []byte) (Route, error) {
	if err := m.Validate(); err != nil {
		return Route{}, err
	}
	bucket, err := BucketForKey(m.Seed, m.BucketCount, key)
	if err != nil {
		return Route{}, err
	}
	owners := m.Owners[bucket]
	return Route{m.Version, bucket, owners[0], append([]string{}, owners[1:]...)}, nil
}
