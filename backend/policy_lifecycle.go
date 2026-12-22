package main

import (
	"context"
	"encoding/json"
	"errors"
	"github.com/jackc/pgx/v5/pgxpool"
	"net/http"
	"strings"
	"sync"
	"time"
)

// Admission uses a separate bounded pool: a lock holder never exhausts the data pool.
var activityPools sync.Map
var activityPoolMu sync.Mutex

func closeActivityPool(db *pgxpool.Pool) {
	activityPoolMu.Lock()
	defer activityPoolMu.Unlock()
	if value, ok := activityPools.LoadAndDelete(db); ok {
		value.(*pgxpool.Pool).Close()
	}
}

func activityPool(db *pgxpool.Pool) (*pgxpool.Pool, error) {
	activityPoolMu.Lock()
	defer activityPoolMu.Unlock()
	if p, ok := activityPools.Load(db); ok {
		return p.(*pgxpool.Pool), nil
	}
	cfg := db.Config().Copy()
	cfg.MaxConns = 8
	cfg.MinConns = 0
	cfg.MaxConnIdleTime = 30 * time.Second
	p, err := pgxpool.NewWithConfig(context.Background(), cfg)
	if err == nil {
		activityPools.Store(db, p)
	}
	return p, err
}
func shardActivity(ctx context.Context, db *pgxpool.Pool, collection string) (context.Context, func(), error) {
	pool, err := activityPool(db)
	if err != nil {
		return ctx, nil, err
	}
	admission, done := context.WithTimeout(ctx, 3*time.Second)
	defer done()
	tx, err := pool.Begin(admission)
	if err != nil {
		return ctx, nil, err
	}
	cleanup := func() {
		clean, stop := context.WithTimeout(context.Background(), 2*time.Second)
		defer stop()
		_ = tx.Rollback(clean)
	}
	var acquired, active bool
	if err = tx.QueryRow(admission, "SELECT pg_try_advisory_xact_lock_shared(hashtextextended($1,0))", "policy-runtime:"+collection).Scan(&acquired); err != nil || !acquired {
		cleanup()
		return ctx, nil, errors.New("runtime is stopping")
	}
	if err = tx.QueryRow(admission, "SELECT "+activeShardPolicySQL+" FROM pollybase_shard_collections c WHERE c.id=$1", collection).Scan(&active); err != nil || !active {
		cleanup()
		return ctx, nil, errors.New("runtime is stopped")
	}
	operation, cancel := context.WithCancel(ctx)
	finished := make(chan struct{})
	go func() {
		timer := time.NewTicker(250 * time.Millisecond)
		defer timer.Stop()
		for {
			select {
			case <-finished:
				return
			case <-operation.Done():
				return
			case <-timer.C:
				check, stop := context.WithTimeout(operation, time.Second)
				var stopped bool
				e := db.QueryRow(check, "SELECT EXISTS(SELECT 1 FROM pollybase_policy_stops p JOIN pollybase_shard_collections c ON c.cluster_id=p.cluster_id AND c.policy_id=p.policy_id WHERE c.id=$1)", collection).Scan(&stopped)
				stop()
				if e != nil || stopped {
					cancel()
					return
				}
			}
		}
	}()
	return operation, func() { close(finished); cancel(); cleanup() }, nil
}
func policyMembers(edge topologyEdge) map[string]bool {
	result := map[string]bool{}
	for _, node := range append([]string{edge.Source, edge.Target}, edge.Targets...) {
		if node != "" {
			result[node] = true
		}
	}
	return result
}
func samePolicyMembers(a, b topologyEdge) bool {
	x, y := policyMembers(a), policyMembers(b)
	if len(x) != len(y) {
		return false
	}
	for node := range x {
		if !y[node] {
			return false
		}
	}
	return true
}

func (s *server) policyDelete(w http.ResponseWriter, r *http.Request, user string) bool {
	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(parts) != 6 || parts[0] != "api" || parts[1] != "clusters" || parts[3] != "topology" || parts[4] != "policies" {
		return false
	}
	cid, pid := parts[2], parts[5]
	if r.Method != "DELETE" || !uuidPattern.MatchString(cid) || !uuidPattern.MatchString(pid) {
		fail(w, 400, "Invalid policy deletion request.")
		return true
	}
	var input struct {
		Name     string `json:"name"`
		Revision *int64 `json:"revision"`
	}
	if !strictShardJSON(w, r, &input) {
		return true
	}
	if len(input.Name) == 0 || len(input.Name) > 160 || input.Revision == nil || *input.Revision < 0 {
		fail(w, 400, "Invalid policy name.")
		return true
	}
	ctx, cancel := context.WithTimeout(r.Context(), 18*time.Second)
	defer cancel()
	tx, err := s.db.Begin(ctx)
	if err != nil {
		fail(w, 503, "Policy unavailable.")
		return true
	}
	defer tx.Rollback(ctx)
	var owner string
	if tx.QueryRow(ctx, "SELECT user_id FROM pollybase_clusters WHERE id=$1 AND user_id=$2 FOR UPDATE", cid, user).Scan(&owner) != nil {
		fail(w, 404, "Policy not found.")
		return true
	}
	var raw []byte
	var revision int64
	var graph topologyGraph
	if tx.QueryRow(ctx, "SELECT revision,graph FROM pollybase_cluster_topologies WHERE cluster_id=$1", cid).Scan(&revision, &raw) != nil || json.Unmarshal(raw, &graph) != nil {
		fail(w, 404, "Policy not found.")
		return true
	}
	var edge *topologyEdge
	if !s.allowClusterConnection(w, r, cid) {
		return true
	}
	for i := range graph.Edges {
		if graph.Edges[i].ID == pid {
			edge = &graph.Edges[i]
		}
	}
	if edge == nil {
		fail(w, 404, "Policy not found.")
		return true
	}
	if *input.Revision != revision {
		fail(w, 409, "Topology changed. Reload before deleting.")
		return true
	}
	if input.Name != edge.Name {
		fail(w, 400, "Enter the exact policy name to delete it.")
		return true
	}
	if _, err = tx.Exec(ctx, "UPDATE pollybase_automation_rules SET enabled=false,lease_token=NULL,lease_until=NULL WHERE cluster_id=$1 AND policy_id=$2", cid, pid); err != nil {
		fail(w, 503, "Could not stop policy automation.")
		return true
	}
	if _, err = tx.Exec(ctx, "UPDATE pollybase_automation_runs SET status='stopped',summary='Policy stopped; automation cancelled.',finished_at=now() WHERE status='running' AND rule_id IN (SELECT id FROM pollybase_automation_rules WHERE cluster_id=$1 AND policy_id=$2)", cid, pid); err != nil {
		fail(w, 503, "Could not stop policy automation.")
		return true
	}
	if _, err = tx.Exec(ctx, "INSERT INTO pollybase_policy_stops(cluster_id,policy_id) VALUES($1,$2) ON CONFLICT DO NOTHING", cid, pid); err != nil || tx.Commit(ctx) != nil {
		fail(w, 503, "Could not stop this policy.")
		return true
	}
	// Do not hold metadata locks while draining already admitted activity.
	pool, err := activityPool(s.db)
	if err != nil {
		fail(w, 503, "Policy stopped. Retry deletion.")
		return true
	}
	gate, err := pool.Begin(ctx)
	if err != nil {
		fail(w, 503, "Policy stopped. Retry deletion.")
		return true
	}
	defer func() {
		clean, stop := context.WithTimeout(context.Background(), 2*time.Second)
		defer stop()
		_ = gate.Rollback(clean)
	}()
	if _, err = gate.Exec(ctx, "SELECT pg_advisory_xact_lock(hashtextextended($1,0))", "policy-automation:"+cid+":"+pid); err != nil {
		fail(w, 409, "Policy stopped. Health checks are draining; retry deletion.")
		return true
	}
	rows, err := s.db.Query(ctx, "SELECT id FROM pollybase_shard_collections WHERE cluster_id=$1 AND policy_id=$2 ORDER BY id", cid, pid)
	if err != nil {
		fail(w, 503, "Policy stopped. Retry deletion.")
		return true
	}
	collections := []string{}
	for rows.Next() {
		var id string
		if rows.Scan(&id) != nil {
			rows.Close()
			fail(w, 503, "Policy stopped. Retry deletion.")
			return true
		}
		collections = append(collections, id)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		fail(w, 503, "Policy stopped. Retry deletion.")
		return true
	}
	for _, collection := range collections {
		if _, err = gate.Exec(ctx, "SELECT pg_advisory_xact_lock(hashtextextended($1,0))", "policy-runtime:"+collection); err != nil {
			fail(w, 409, "Policy stopped. Operations are still draining; retry deletion.")
			return true
		}
	}
	final, err := s.db.Begin(ctx)
	if err != nil {
		fail(w, 503, "Policy stopped. Retry deletion.")
		return true
	}
	defer final.Rollback(ctx)
	if final.QueryRow(ctx, "SELECT user_id FROM pollybase_clusters WHERE id=$1 AND user_id=$2 FOR UPDATE", cid, user).Scan(&owner) != nil {
		fail(w, 404, "Policy not found.")
		return true
	}
	if final.QueryRow(ctx, "SELECT revision,graph FROM pollybase_cluster_topologies WHERE cluster_id=$1", cid).Scan(&revision, &raw) != nil || json.Unmarshal(raw, &graph) != nil {
		fail(w, 503, "Policy stopped. Retry deletion.")
		return true
	}
	kept := []topologyEdge{}
	locked, lockErr := final.Query(ctx, "SELECT id FROM pollybase_shard_collections WHERE cluster_id=$1 AND policy_id=$2 ORDER BY id FOR UPDATE", cid, pid)
	if lockErr != nil {
		fail(w, 503, "Policy stopped. Retry deletion.")
		return true
	}
	for locked.Next() {
	}
	lockErr = locked.Err()
	locked.Close()
	if lockErr != nil {
		fail(w, 503, "Policy stopped. Retry deletion.")
		return true
	}
	for _, item := range graph.Edges {
		if item.ID != pid {
			kept = append(kept, item)
		}
	}
	graph.Edges = kept
	graph.Revision = revision + 1
	raw, _ = json.Marshal(graph)
	if _, err = final.Exec(ctx, "UPDATE pollybase_cluster_topologies SET graph=$2,revision=$3,updated_at=now() WHERE cluster_id=$1", cid, raw, graph.Revision); err == nil {
		_, err = final.Exec(ctx, "UPDATE pollybase_shard_imports SET state='failed',lease_token=NULL,lease_until=NULL,message='Policy deleted. Runtime stopped; stored records preserved.',updated_at=now() WHERE collection_id=ANY($1::uuid[]) AND state<>'succeeded'", collections)
	}
	if err != nil || final.Commit(ctx) != nil {
		fail(w, 503, "Policy stopped. Retry deletion.")
		return true
	}
	respond(w, 200, graph)
	return true
}
