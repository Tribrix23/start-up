package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"time"
)

func (s *server) automationAPI(w http.ResponseWriter, r *http.Request, user string) bool {
	p := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(p) < 4 || p[0] != "api" || p[1] != "clusters" || p[3] != "automations" {
		return false
	}
	cid := p[2]
	var owned bool
	if !uuidPattern.MatchString(cid) || s.db.QueryRow(r.Context(), "SELECT EXISTS(SELECT 1 FROM pollybase_clusters WHERE id=$1 AND user_id=$2)", cid, user).Scan(&owned) != nil || !owned {
		fail(w, 404, "Cluster not found.")
		return true
	}
	if !s.allowClusterConnection(w, r, cid) {
		return true
	}
	if len(p) == 4 && r.Method == "GET" {
		var rules, runs json.RawMessage
		e := s.db.QueryRow(r.Context(), `SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'policyId',policy_id,'intervalSeconds',interval_seconds,'enabled',enabled,'nextRun',next_run,'running',lease_until>now()) ORDER BY created_at),'[]') FROM pollybase_automation_rules WHERE cluster_id=$1`, cid).Scan(&rules)
		if e == nil {
			e = s.db.QueryRow(r.Context(), `SELECT coalesce(jsonb_agg(x.data ORDER BY x.started_at DESC),'[]') FROM (SELECT started_at,jsonb_build_object('id',id,'ruleId',rule_id,'name',rule_name,'status',status,'summary',summary,'startedAt',started_at,'finishedAt',finished_at) data FROM pollybase_automation_runs WHERE cluster_id=$1 ORDER BY started_at DESC LIMIT 100)x`, cid).Scan(&runs)
		}
		if e != nil {
			fail(w, 503, "Automation history unavailable.")
			return true
		}
		respond(w, 200, map[string]any{"rules": rules, "runs": runs})
		return true
	}
	if len(p) == 4 && r.Method == "POST" {
		var input struct {
			Name     string `json:"name"`
			PolicyID string `json:"policyId"`
			Interval int    `json:"intervalSeconds"`
		}
		if !strictShardJSON(w, r, &input) {
			return true
		}
		input.Name = strings.TrimSpace(input.Name)
		if len(input.Name) < 2 || len(input.Name) > 100 || !uuidPattern.MatchString(input.PolicyID) || !allowed(fmt.Sprint(input.Interval), "60", "300", "900", "3600") {
			fail(w, 400, "Choose a name, saved policy, and supported interval.")
			return true
		}
		tx, e := s.db.Begin(r.Context())
		if e != nil {
			fail(w, 503, "Automation unavailable.")
			return true
		}
		defer tx.Rollback(r.Context())
		var lock string
		if tx.QueryRow(r.Context(), "SELECT id FROM pollybase_clusters WHERE id=$1 AND user_id=$2 FOR UPDATE", cid, user).Scan(&lock) != nil {
			fail(w, 404, "Cluster not found.")
			return true
		}
		var raw []byte
		var graph topologyGraph
		if tx.QueryRow(r.Context(), "SELECT graph FROM pollybase_cluster_topologies WHERE cluster_id=$1", cid).Scan(&raw) != nil || json.Unmarshal(raw, &graph) != nil {
			fail(w, 400, "Create a policy in Topology first.")
			return true
		}
		var members map[string]bool
		for _, edge := range graph.Edges {
			if edge.ID == input.PolicyID && !edge.Draft {
				members = policyMembers(edge)
			}
		}
		var stopped bool
		_ = tx.QueryRow(r.Context(), "SELECT EXISTS(SELECT 1 FROM pollybase_policy_stops WHERE cluster_id=$1 AND policy_id=$2)", cid, input.PolicyID).Scan(&stopped)
		if len(members) < 2 || stopped {
			fail(w, 400, "Choose a connected, active policy.")
			return true
		}
		var unsupported, count int
		ids := []string{}
		for id := range members {
			ids = append(ids, id)
		}
		if tx.QueryRow(r.Context(), "SELECT count(*) FROM pollybase_database_connections WHERE id=ANY($1::uuid[]) AND adapter='mongo'", ids).Scan(&unsupported) != nil || unsupported > 0 {
			fail(w, 400, "Policy health checks currently support PostgreSQL databases.")
			return true
		}
		if tx.QueryRow(r.Context(), "SELECT count(*) FROM pollybase_automation_rules WHERE cluster_id=$1", cid).Scan(&count) != nil || count >= 32 {
			fail(w, 400, "This cluster has reached its automation rule limit.")
			return true
		}
		rid := id()
		_, e = tx.Exec(r.Context(), "INSERT INTO pollybase_automation_rules(id,cluster_id,policy_id,name,interval_seconds) VALUES($1,$2,$3,$4,$5)", rid, cid, input.PolicyID, input.Name, input.Interval)
		if e != nil || tx.Commit(r.Context()) != nil {
			fail(w, 503, "Could not save automation.")
			return true
		}
		respond(w, 201, map[string]any{"id": rid})
		return true
	}
	if len(p) >= 5 && uuidPattern.MatchString(p[4]) {
		if len(p) == 5 && r.Method == "PATCH" {
			var input struct {
				Enabled *bool `json:"enabled"`
			}
			if !strictShardJSON(w, r, &input) {
				return true
			}
			if input.Enabled == nil {
				fail(w, 400, "Provide enabled.")
				return true
			}
			tx, e := s.db.Begin(r.Context())
			if e != nil {
				fail(w, 503, "Automation unavailable.")
				return true
			}
			defer tx.Rollback(r.Context())
			var lock string
			if tx.QueryRow(r.Context(), "SELECT id FROM pollybase_clusters WHERE id=$1 AND user_id=$2 FOR UPDATE", cid, user).Scan(&lock) != nil {
				fail(w, 404, "Cluster not found.")
				return true
			}
			tag, e := tx.Exec(r.Context(), "UPDATE pollybase_automation_rules SET enabled=$3,next_run=now() WHERE id=$1 AND cluster_id=$2 AND NOT EXISTS(SELECT 1 FROM pollybase_policy_stops p WHERE p.cluster_id=$2 AND p.policy_id=pollybase_automation_rules.policy_id)", p[4], cid, *input.Enabled)
			if e != nil || tag.RowsAffected() != 1 {
				fail(w, 409, "Rule unavailable or its policy is stopped.")
				return true
			}
			if tx.Commit(r.Context()) != nil {
				fail(w, 503, "Could not save rule state.")
				return true
			}
			respond(w, 200, map[string]bool{"saved": true})
			return true
		}
		if len(p) == 6 && p[5] == "run" && r.Method == "POST" {
			tag, e := s.db.Exec(r.Context(), "UPDATE pollybase_automation_rules SET next_run=now() WHERE id=$1 AND cluster_id=$2 AND enabled AND (lease_until IS NULL OR lease_until<now())", p[4], cid)
			if e != nil || tag.RowsAffected() != 1 {
				fail(w, 409, "Enable this rule and wait for its current run to finish.")
				return true
			}
			respond(w, 202, map[string]bool{"queued": true})
			return true
		}
	}
	fail(w, 405, "Unsupported automation action.")
	return true
}

func (s *server) runAutomationWorker(ctx context.Context) {
	timer := time.NewTicker(time.Second)
	defer timer.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-timer.C:
		}
		func() {
			step, cancel := context.WithTimeout(ctx, 25*time.Second)
			defer cancel()
			_, _ = s.db.Exec(step, "UPDATE pollybase_automation_runs SET status='failed',summary='Worker interrupted; the rule will retry on its next run.',finished_at=now() WHERE status='running' AND started_at<now()-interval '65 seconds'")
			tx, e := s.db.Begin(step)
			if e != nil {
				return
			}
			defer tx.Rollback(step)
			var rid, cid, pid, user, name string
			var interval int
			e = tx.QueryRow(step, `SELECT a.id,a.cluster_id,a.policy_id,k.user_id,a.name,a.interval_seconds FROM pollybase_automation_rules a JOIN pollybase_clusters k ON k.id=a.cluster_id WHERE a.enabled AND a.next_run<=now() AND (a.lease_until IS NULL OR a.lease_until<now()) AND NOT EXISTS(SELECT 1 FROM pollybase_policy_stops p WHERE p.cluster_id=a.cluster_id AND p.policy_id=a.policy_id) ORDER BY a.next_run FOR UPDATE OF a SKIP LOCKED LIMIT 1`).Scan(&rid, &cid, &pid, &user, &name, &interval)
			if e != nil {
				return
			}
			token, run := id(), id()
			if _, e = tx.Exec(step, "UPDATE pollybase_automation_rules SET lease_token=$2,lease_until=now()+interval '60 seconds' WHERE id=$1", rid, token); e != nil {
				return
			}
			if _, e = tx.Exec(step, "INSERT INTO pollybase_automation_runs(id,rule_id,cluster_id,rule_name,status,summary) VALUES($1,$2,$3,$4,'running','Checking connected policy databases…')", run, rid, cid, name); e != nil || tx.Commit(step) != nil {
				return
			}
			operation, stop := context.WithTimeout(step, 18*time.Second)
			status, summary := s.checkAutomationPolicy(operation, cid, pid, user)
			stop()
			finish, done := context.WithTimeout(ctx, 3*time.Second)
			defer done()
			final, e := s.db.Begin(finish)
			if e != nil {
				return
			}
			defer final.Rollback(finish)
			tag, e := final.Exec(finish, "UPDATE pollybase_automation_rules SET lease_token=NULL,lease_until=NULL,next_run=now()+make_interval(secs=>interval_seconds),enabled=enabled AND $3<>'stopped' WHERE id=$1 AND lease_token=$2", rid, token, status)
			if e != nil || tag.RowsAffected() != 1 {
				return
			}
			if _, e = final.Exec(finish, "UPDATE pollybase_automation_runs SET status=$2,summary=$3,finished_at=now() WHERE id=$1", run, status, summary); e != nil {
				return
			}
			_ = final.Commit(finish)
			_, _ = s.db.Exec(finish, "DELETE FROM pollybase_automation_runs WHERE cluster_id=$1 AND id IN (SELECT id FROM pollybase_automation_runs WHERE cluster_id=$1 ORDER BY started_at DESC OFFSET 500)", cid)
		}()
	}
}
func (s *server) checkAutomationPolicy(ctx context.Context, cid, pid, user string) (string, string) {
	pool, poolErr := activityPool(s.db)
	if poolErr != nil {
		return "failed", "Health-check admission unavailable."
	}
	gate, gateErr := pool.Begin(ctx)
	if gateErr != nil {
		return "failed", "Health-check admission unavailable."
	}
	defer func() {
		clean, done := context.WithTimeout(context.Background(), 2*time.Second)
		defer done()
		_ = gate.Rollback(clean)
	}()
	var acquired bool
	if gate.QueryRow(ctx, "SELECT pg_try_advisory_xact_lock_shared(hashtextextended($1,0))", "policy-automation:"+cid+":"+pid).Scan(&acquired) != nil || !acquired {
		return "stopped", "Policy is stopping; automation disabled."
	}
	operation, cancel := context.WithCancel(ctx)
	defer cancel()
	ctx = operation
	go func() {
		timer := time.NewTicker(250 * time.Millisecond)
		defer timer.Stop()
		for {
			select {
			case <-operation.Done():
				return
			case <-timer.C:
				check, done := context.WithTimeout(operation, time.Second)
				var stopped bool
				e := s.db.QueryRow(check, "SELECT EXISTS(SELECT 1 FROM pollybase_policy_stops WHERE cluster_id=$1 AND policy_id=$2)", cid, pid).Scan(&stopped)
				done()
				if e != nil || stopped {
					cancel()
					return
				}
			}
		}
	}()
	var raw []byte
	var graph topologyGraph
	var stopped bool
	if s.db.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM pollybase_policy_stops WHERE cluster_id=$1 AND policy_id=$2)", cid, pid).Scan(&stopped) != nil {
		return "failed", "Could not check policy state."
	}
	if stopped {
		return "stopped", "Policy stopped; automation disabled."
	}
	if s.db.QueryRow(ctx, "SELECT graph FROM pollybase_cluster_topologies WHERE cluster_id=$1", cid).Scan(&raw) != nil || json.Unmarshal(raw, &graph) != nil {
		return "failed", "Could not load policy."
	}
	members := map[string]bool{}
	for _, edge := range graph.Edges {
		if edge.ID == pid && !edge.Draft {
			members = policyMembers(edge)
		}
	}
	if len(members) < 2 {
		return "stopped", "Policy no longer has enough connected databases; automation disabled."
	}
	var wg sync.WaitGroup
	var mu sync.Mutex
	healthy := 0
	slots := make(chan struct{}, 4)
	for node := range members {
		wg.Add(1)
		go func(node string) {
			defer wg.Done()
			select {
			case slots <- struct{}{}:
			case <-ctx.Done():
				return
			}
			defer func() { <-slots }()
			check, cancel := context.WithTimeout(ctx, 4*time.Second)
			defer cancel()
			conn, e := s.shardRuntime(cid, user).open(check, node)
			if e != nil {
				return
			}
			defer closeShard(conn)
			var one int
			if conn.QueryRow(check, "SELECT 1").Scan(&one) == nil && one == 1 {
				mu.Lock()
				healthy++
				mu.Unlock()
			}
		}(node)
	}
	wg.Wait()
	if healthy != len(members) {
		return "failed", fmt.Sprintf("%d of %d connected databases responded.", healthy, len(members))
	}
	return "succeeded", fmt.Sprintf("All %d connected databases responded.", healthy)
}
