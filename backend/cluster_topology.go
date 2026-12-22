package main

import (
	"encoding/json"
	"errors"
	"io"
	"math"
	"net/http"
	"pollybase/backend/internal/sharding"
	"strings"

	"github.com/jackc/pgx/v5"
)

type topologyPoint struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}
type topologyPolicySettings struct {
	Strategy         string `json:"strategy,omitempty"`
	Key              string `json:"key,omitempty"`
	Shards           int    `json:"shards,omitempty"`
	Mode             string `json:"mode,omitempty"`
	IntervalSeconds  int    `json:"intervalSeconds,omitempty"`
	FailureThreshold int    `json:"failureThreshold,omitempty"`
	ReadWeight       *int   `json:"readWeight,omitempty"`
	RangeBoundaries  string `json:"rangeBoundaries,omitempty"`
	TimeInterval     string `json:"timeInterval,omitempty"`
}

func validatePolicySettings(kind string, value *topologyPolicySettings) error {
	if value == nil {
		return nil
	}
	valid := false
	switch kind {
	case "sharding":
		if err := policyPartition(value).Validate(); err != nil {
			return err
		}
		valid = policyPartition(value).Validate() == nil && strings.TrimSpace(value.Key) != "" && len(value.Key) <= 128 && value.Shards >= 2 && value.Shards <= 128 && value.Mode == "" && value.IntervalSeconds == 0 && value.FailureThreshold == 0 && value.ReadWeight == nil
	case "replication":
		valid = allowed(value.Mode, "asynchronous", "synchronous") && value.Strategy == "" && value.Key == "" && value.Shards == 0 && value.IntervalSeconds == 0 && value.FailureThreshold == 0 && value.ReadWeight == nil
	case "routing":
		valid = allowed(value.Strategy, "round-robin", "read-preferred", "primary-only") && value.ReadWeight != nil && *value.ReadWeight >= 0 && *value.ReadWeight <= 100 && (value.Strategy != "primary-only" || *value.ReadWeight == 0) && (value.Strategy != "round-robin" || *value.ReadWeight == 50) && value.Mode == "" && value.Key == "" && value.Shards == 0 && value.IntervalSeconds == 0 && value.FailureThreshold == 0
	case "resilience":
		valid = allowed(value.Mode, "manual", "automatic") && value.IntervalSeconds >= 5 && value.IntervalSeconds <= 3600 && value.FailureThreshold >= 2 && value.FailureThreshold <= 20 && value.Strategy == "" && value.Key == "" && value.Shards == 0 && value.ReadWeight == nil
	}
	if kind != "sharding" && (value.RangeBoundaries != "" || value.TimeInterval != "") {
		valid = false
	}
	if !valid {
		return errors.New("Invalid settings for this policy type. Check the strategy, mode, and numeric limits.")
	}
	return nil
}

type topologyPorts struct {
	Source  string            `json:"source,omitempty"`
	Input   string            `json:"input,omitempty"`
	Output  string            `json:"output,omitempty"`
	Targets map[string]string `json:"targets,omitempty"`
}
type topologyEdge struct {
	Draft       bool                    `json:"draft,omitempty"`
	Ports       *topologyPorts          `json:"ports,omitempty"`
	Targets     []string                `json:"targets,omitempty"`
	Position    *topologyPoint          `json:"position,omitempty"`
	ID          string                  `json:"id"`
	Source      string                  `json:"source"`
	Target      string                  `json:"target"`
	Type        string                  `json:"type"`
	Name        string                  `json:"name"`
	Description string                  `json:"description"`
	Settings    *topologyPolicySettings `json:"settings,omitempty"`
}
type topologyGraph struct {
	Revision  int64                    `json:"revision"`
	Positions map[string]topologyPoint `json:"positions"`
	Edges     []topologyEdge           `json:"edges"`
}

func validateTopology(graph topologyGraph, nodes map[string]string) error {
	if graph.Revision < 0 || len(graph.Positions) > 500 || len(graph.Edges) > 1000 {
		return errors.New("Topology is too large or has an invalid revision.")
	}
	for id, point := range graph.Positions {
		if _, ok := nodes[id]; !ok || math.IsNaN(point.X) || math.IsNaN(point.Y) || math.IsInf(point.X, 0) || math.IsInf(point.Y, 0) || point.X < -1000000 || point.X > 1000000 || point.Y < -1000000 || point.Y > 1000000 {
			return errors.New("Node positions must reference this cluster's connected databases and stay within the canvas.")
		}
	}
	seen, ids := map[string]bool{}, map[string]bool{}
	replication := map[string][]string{}
	for _, edge := range graph.Edges {
		if edge.Position != nil {
			p := edge.Position
			if math.IsNaN(p.X) || math.IsNaN(p.Y) || math.IsInf(p.X, 0) || math.IsInf(p.Y, 0) || math.Abs(p.X) > 1000000 || math.Abs(p.Y) > 1000000 {
				return errors.New("Invalid policy card position.")
			}
		}
		if edge.Ports != nil {
			p := edge.Ports
			for _, side := range []string{p.Source, p.Input, p.Output} {
				if side != "" && side != "left" && side != "right" {
					return errors.New("Invalid connection port.")
				}
			}
			if len(p.Targets) > 128 {
				return errors.New("Too many connection ports.")
			}
			for node, side := range p.Targets {
				if _, ok := nodes[node]; !ok || (side != "left" && side != "right") {
					return errors.New("Invalid target connection port.")
				}
			}
		}
		if edge.Draft {
			if len(edge.Targets) > 128 {
				return errors.New("Too many draft targets.")
			}
			if !uuidPattern.MatchString(edge.ID) || ids[edge.ID] || edge.Position == nil || !allowed(edge.Type, "sharding", "replication", "routing", "resilience") || strings.TrimSpace(edge.Name) == "" || len(edge.Name) > 160 || len(edge.Description) > 1000 {
				return errors.New("Invalid draft policy.")
			}
			engine := ""
			connected := map[string]bool{}
			for _, node := range append([]string{edge.Source, edge.Target}, edge.Targets...) {
				if node == "" {
					continue
				}
				adapter, ok := nodes[node]
				if !ok {
					return errors.New("Draft references an unknown database.")
				}
				if engine != "" && (engine == "mongo") != (adapter == "mongo") {
					return errors.New("Connect compatible database engines.")
				}
				engine = adapter
				connected[node] = true
			}
			if edge.Settings != nil && edge.Type == "sharding" {
				edge.Settings.Shards = max(2, len(connected))
			}
			if err := validatePolicySettings(edge.Type, edge.Settings); err != nil {
				return err
			}
			ids[edge.ID] = true
			continue
		}
		source, sourceOK := nodes[edge.Source]
		target, targetOK := nodes[edge.Target]
		key := edge.Source + ":" + edge.Target + ":" + edge.Type
		if !uuidPattern.MatchString(edge.ID) || ids[edge.ID] || seen[key] || !sourceOK || !targetOK || edge.Source == edge.Target || !allowed(edge.Type, "replication", "sharding", "routing", "resilience") || strings.TrimSpace(edge.Name) == "" || len(edge.Name) > 160 || len(edge.Description) > 1000 {
			return errors.New("Each link needs a unique ID, a name, a valid policy type, and two different databases in this cluster.")
		}
		if (source == "mongo") != (target == "mongo") {
			return errors.New("Link compatible database engines. PostgreSQL adapters can link to each other; MongoDB links require another MongoDB database.")
		}
		connected := map[string]bool{edge.Source: true, edge.Target: true}
		if len(edge.Targets) > 128 {
			return errors.New("Too many connected databases.")
		}
		for _, targetID := range edge.Targets {
			adapter, ok := nodes[targetID]
			if !ok || targetID == edge.Source || (adapter == "mongo") != (source == "mongo") {
				return errors.New("Invalid policy connection.")
			}
			connected[targetID] = true
		}
		if edge.Type == "sharding" && edge.Settings != nil {
			edge.Settings.Shards = len(connected)
		}
		if err := validatePolicySettings(edge.Type, edge.Settings); err != nil {
			return err
		}
		ids[edge.ID] = true
		seen[key] = true
		if edge.Type == "replication" {
			replication[edge.Source] = append(replication[edge.Source], edge.Target)
			replication[edge.Source] = append(replication[edge.Source], edge.Targets...)
		}
	}
	visiting, visited := map[string]bool{}, map[string]bool{}
	var cycle func(string) bool
	cycle = func(id string) bool {
		if visiting[id] {
			return true
		}
		if visited[id] {
			return false
		}
		visiting[id] = true
		for _, target := range replication[id] {
			if cycle(target) {
				return true
			}
		}
		visiting[id] = false
		visited[id] = true
		return false
	}
	for id := range replication {
		if cycle(id) {
			return errors.New("Replication links cannot form a cycle.")
		}
	}
	return nil
}

func (s *server) clusterTopology(w http.ResponseWriter, r *http.Request, user string) bool {
	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(parts) != 4 || parts[0] != "api" || parts[1] != "clusters" || parts[3] != "topology" {
		return false
	}
	cid := parts[2]
	if !uuidPattern.MatchString(cid) {
		fail(w, 404, "Cluster not found.")
		return true
	}
	if r.Method != "GET" && r.Method != "PUT" {
		fail(w, 405, "Unsupported topology action.")
		return true
	}
	ctx := r.Context()
	tx, e := s.db.Begin(ctx)
	if e != nil {
		fail(w, 503, "Topology unavailable.")
		return true
	}
	defer tx.Rollback(ctx)
	var owner string
	query := "SELECT user_id FROM pollybase_clusters WHERE id=$1 AND user_id=$2"
	if r.Method == "PUT" {
		query += " FOR UPDATE"
	}
	if e = tx.QueryRow(ctx, query, cid, user).Scan(&owner); e != nil {
		if errors.Is(e, pgx.ErrNoRows) {
			fail(w, 404, "Cluster not found.")
		} else {
			fail(w, 503, "Topology unavailable.")
		}
		return true
	}
	rows, e := tx.Query(ctx, "SELECT id,adapter FROM pollybase_database_connections WHERE cluster_id=$1 AND user_id=$2", cid, user)
	if e != nil {
		fail(w, 503, "Connected databases unavailable.")
		return true
	}
	nodes := map[string]string{}
	for rows.Next() {
		var id, adapter string
		if rows.Scan(&id, &adapter) != nil {
			rows.Close()
			fail(w, 503, "Connected databases unavailable.")
			return true
		}
		nodes[id] = adapter
	}
	rowError := rows.Err()
	rows.Close()
	if rowError != nil {
		fail(w, 503, "Connected databases unavailable.")
		return true
	}
	current := topologyGraph{Positions: map[string]topologyPoint{}, Edges: []topologyEdge{}}
	var raw []byte
	e = tx.QueryRow(ctx, "SELECT revision,graph FROM pollybase_cluster_topologies WHERE cluster_id=$1", cid).Scan(&current.Revision, &raw)
	if e != nil && !errors.Is(e, pgx.ErrNoRows) {
		fail(w, 503, "Saved topology unavailable.")
		return true
	}
	if len(raw) > 0 {
		revision := current.Revision
		if json.Unmarshal(raw, &current) != nil {
			fail(w, 503, "Saved topology unavailable.")
			return true
		}
		current.Revision = revision
	}
	if current.Positions == nil {
		current.Positions = map[string]topologyPoint{}
	}
	if current.Edges == nil {
		current.Edges = []topologyEdge{}
	}
	if r.Method == "GET" {
		for id := range current.Positions {
			if _, exists := nodes[id]; !exists {
				delete(current.Positions, id)
			}
		}
		valid := []topologyEdge{}
		for _, edge := range current.Edges {
			_, sourceOK := nodes[edge.Source]
			_, targetOK := nodes[edge.Target]
			if (sourceOK || edge.Draft && edge.Source == "") && (targetOK || edge.Draft && edge.Target == "") {
				targets := []string{}
				for _, target := range edge.Targets {
					if _, ok := nodes[target]; ok {
						targets = append(targets, target)
					}
				}
				edge.Targets = targets
				valid = append(valid, edge)
			}
		}
		current.Edges = valid
		respond(w, 200, current)
		return true
	}
	r.Body = http.MaxBytesReader(w, r.Body, 256*1024)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	var next topologyGraph
	if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") || decoder.Decode(&next) != nil || decoder.Decode(&struct{}{}) != io.EOF {
		fail(w, 400, "Invalid topology document.")
		return true
	}
	if e := validateTopology(next, nodes); e != nil {
		fail(w, 400, e.Error())
		return true
	}

	runtimeRows, runtimeErr := tx.Query(ctx, "SELECT policy_id,shard_key,partition_config FROM pollybase_shard_collections WHERE cluster_id=$1", cid)
	if runtimeErr != nil {
		fail(w, 503, "Could not check live sharding policies.")
		return true
	}
	type activePartition struct {
		key    string
		config sharding.PartitionConfig
	}
	active := map[string]activePartition{}
	for runtimeRows.Next() {
		var policy, key string
		var rawConfig []byte
		var config sharding.PartitionConfig
		if runtimeRows.Scan(&policy, &key, &rawConfig) != nil || json.Unmarshal(rawConfig, &config) != nil {
			runtimeRows.Close()
			fail(w, 503, "Could not check live sharding policies.")
			return true
		}
		active[policy] = activePartition{key, config}
	}
	runtimeErr = runtimeRows.Err()
	runtimeRows.Close()
	if runtimeErr != nil {
		fail(w, 503, "Could not check live sharding policies.")
		return true
	}
	for policy, partition := range active {
		valid := false
		present := false
		for _, edge := range next.Edges {
			if edge.ID == policy {
				present = true
			}
			if edge.ID == policy && edge.Type == "sharding" && !edge.Draft {
				actual := "id"
				if edge.Settings != nil {
					actual = edge.Settings.Key
				}
				valid = actual == partition.key && samePartition(policyPartition(edge.Settings), partition.config)
			}
		}
		if present && !valid {
			fail(w, 409, "A live collection uses this sharding policy. Its partition settings and shard key must remain intact.")
			return true
		}
		var oldEdge, newEdge *topologyEdge
		for i := range current.Edges {
			if current.Edges[i].ID == policy {
				oldEdge = &current.Edges[i]
			}
		}
		for i := range next.Edges {
			if next.Edges[i].ID == policy {
				newEdge = &next.Edges[i]
			}
		}
		if oldEdge != nil && (newEdge == nil || !policyKeepsMembers(*oldEdge, *newEdge)) {
			fail(w, 409, "A live policy cannot be cut or removed through topology updates. Use the trash tool to stop and delete it.")
			return true
		}
		if oldEdge == nil && newEdge != nil {
			fail(w, 409, "A removed live policy cannot be recreated. Add a new policy instead.")
			return true
		}
	}
	for _, old := range current.Edges {
		var stopping bool
		if tx.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM pollybase_policy_stops WHERE cluster_id=$1 AND policy_id=$2)", cid, old.ID).Scan(&stopping) != nil {
			fail(w, 503, "Could not verify policy lifecycle.")
			return true
		}
		if stopping {
			for _, item := range next.Edges {
				if item.ID == old.ID {
					a, _ := json.Marshal(old)
					b, _ := json.Marshal(item)
					if string(a) != string(b) {
						fail(w, 409, "This policy is stopping. Finish deletion before editing it.")
						return true
					}
				}
			}
		}
	}
	if next.Revision != current.Revision {
		fail(w, 409, "This topology changed in another tab. Reload it before saving.")
		return true
	}
	for _, old := range current.Edges {
		found := false
		for _, item := range next.Edges {
			if item.ID == old.ID {
				found = true
			}
		}
		if !found {
			_, sourcePresent := nodes[old.Source]
			_, targetPresent := nodes[old.Target]
			if (sourcePresent || old.Source == "") && (targetPresent || old.Target == "") {
				fail(w, 409, "Use the trash tool and exact policy name to delete a policy.")
				return true
			}
		}
	}
	for _, item := range next.Edges {
		found := false
		for _, old := range current.Edges {
			if old.ID == item.ID {
				found = true
			}
		}
		if !found {
			var stopped bool
			if tx.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM pollybase_policy_stops WHERE cluster_id=$1 AND policy_id=$2)", cid, item.ID).Scan(&stopped) != nil || stopped {
				fail(w, 409, "A stopped policy cannot be recreated. Add a new policy instead.")
				return true
			}
		}
	}
	if next.Positions == nil {
		next.Positions = map[string]topologyPoint{}
	}
	if next.Edges == nil {
		next.Edges = []topologyEdge{}
	}
	next.Revision++
	encoded, e := json.Marshal(next)
	if e != nil {
		fail(w, 400, "Invalid topology document.")
		return true
	}
	_, e = tx.Exec(ctx, "INSERT INTO pollybase_cluster_topologies(cluster_id,revision,graph) VALUES($1,$2,$3) ON CONFLICT(cluster_id) DO UPDATE SET revision=excluded.revision,graph=excluded.graph,updated_at=now()", cid, next.Revision, string(encoded))
	if e != nil || tx.Commit(ctx) != nil {
		fail(w, 503, "Could not save topology.")
		return true
	}
	respond(w, 200, next)
	return true
}
