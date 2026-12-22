package main

import (
	"encoding/json"
	"errors"
	"github.com/jackc/pgx/v5/pgconn"
	"net/http"
	"strings"
	"time"
)

func (s *server) databaseConnections(w http.ResponseWriter, r *http.Request, user string) bool {
	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(parts) < 4 || parts[0] != "api" || parts[1] != "clusters" || parts[3] != "databases" {
		return false
	}
	cid := parts[2]
	if !uuidPattern.MatchString(cid) {
		fail(w, 404, "Cluster not found.")
		return true
	}
	var owned bool
	if e := s.db.QueryRow(r.Context(), "SELECT EXISTS(SELECT 1 FROM pollybase_clusters WHERE id=$1 AND user_id=$2)", cid, user).Scan(&owned); e != nil {
		fail(w, 503, "Could not check ownership.")
		return true
	}
	if !owned {
		fail(w, 404, "Cluster not found.")
		return true
	}
	ctx := r.Context()
	if r.Method == "GET" && len(parts) == 4 {
		rows, e := s.db.Query(ctx, "SELECT id,name,adapter,region,host,database_name,status,server_version,latency_ms,verified_at,created_at,capacity_bytes,capacity_checked_at,telemetry FROM pollybase_database_connections WHERE cluster_id=$1 AND user_id=$2 ORDER BY created_at DESC", cid, user)
		if e != nil {
			fail(w, 503, "Could not load databases.")
			return true
		}
		defer rows.Close()
		result := []map[string]any{}
		for rows.Next() {
			var id, name, adapter, region, host, db, status, version string
			var latency int64
			var capacity *int64
			var verified, created, capacityChecked any
			var telemetry databaseTelemetry
			var telemetryJSON []byte
			if rows.Scan(&id, &name, &adapter, &region, &host, &db, &status, &version, &latency, &verified, &created, &capacity, &capacityChecked, &telemetryJSON) != nil {
				fail(w, 503, "Could not read databases.")
				return true
			}
			_ = json.Unmarshal(telemetryJSON, &telemetry)
			result = append(result, map[string]any{"id": id, "name": name, "adapter": adapter, "region": region, "host": host, "database": db, "status": status, "version": version, "latencyMs": latency, "verifiedAt": verified, "createdAt": created, "tlsVerified": true, "capacityBytes": capacity, "capacityCheckedAt": capacityChecked, "telemetry": telemetry})
		}
		if rows.Err() != nil {
			fail(w, 503, "Could not read databases.")
			return true
		}
		respond(w, 200, map[string]any{"databases": result})
		return true
	}
	if r.Method == "DELETE" && len(parts) == 5 && uuidPattern.MatchString(parts[4]) {
		var inUse bool
		if err := s.db.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM pollybase_shard_members WHERE connection_id=$1)", parts[4]).Scan(&inUse); err != nil {
			fail(w, 503, "Could not check shard membership.")
			return true
		}
		if inUse {
			fail(w, 409, "This database is part of a live collection. Remove it from the shard membership and wait for redistribution and cleanup before disconnecting.")
			return true
		}
		var activeImport bool
		if e := s.db.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM pollybase_shard_imports WHERE source_id=$1 AND (state IN ('queued','running','needs_review') OR (mode='online' AND state<>'succeeded')))", parts[4]).Scan(&activeImport); e != nil {
			fail(w, 503, "Could not check source imports.")
			return true
		}
		if activeImport {
			fail(w, 409, "This database is a source for an unfinished import. Finish or review the import before disconnecting.")
			return true
		}
		var activeSQL bool
		if e := s.db.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM pollybase_native_sql_jobs WHERE connection_id=$1 AND state IN ('queued','running','needs_review'))", parts[4]).Scan(&activeSQL); e != nil {
			fail(w, 503, "Could not check native SQL operations.")
			return true
		}
		if activeSQL {
			fail(w, 409, "This connection has a queued or running native SQL operation. Finish or review that operation before disconnecting.")
			return true
		}
		if !s.destructive(w, r, user) {
			return true
		}
		tag, e := s.db.Exec(ctx, "DELETE FROM pollybase_database_connections WHERE id=$1 AND cluster_id=$2 AND user_id=$3", parts[4], cid, user)
		if e != nil {
			fail(w, 503, "Could not disconnect database.")
		} else if tag.RowsAffected() == 0 {
			fail(w, 404, "Database not found.")
		} else {
			respond(w, 200, map[string]bool{"deleted": true})
		}
		return true
	}
	if r.Method != "POST" || len(parts) > 6 || (len(parts) == 5 && parts[4] != "test") || (len(parts) == 6 && (!allowed(parts[5], "test", "observe") || !uuidPattern.MatchString(parts[4]))) {
		fail(w, 405, "Unsupported database action.")
		return true
	}
	if !s.allowClusterConnection(w, r, cid) {
		return true
	}
	observing := len(parts) == 6 && parts[5] == "observe"
	if observing {
		// Claim once per registration across tabs and API replicas. Failed attempts also cool down.
		tag, e := s.db.Exec(ctx, "UPDATE pollybase_database_connections SET observed_attempt_at=now() WHERE id=$1 AND cluster_id=$2 AND user_id=$3 AND (observed_attempt_at IS NULL OR observed_attempt_at<now()-interval '45 seconds')", parts[4], cid, user)
		if e != nil {
			fail(w, 503, "Measurements temporarily unavailable.")
			return true
		}
		if tag.RowsAffected() == 0 {
			var exists bool
			if e := s.db.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM pollybase_database_connections WHERE id=$1 AND cluster_id=$2 AND user_id=$3)", parts[4], cid, user).Scan(&exists); e != nil {
				fail(w, 503, "Measurements temporarily unavailable.")
				return true
			}
			if !exists {
				fail(w, 404, "Database not found.")
				return true
			}
			respond(w, 200, map[string]bool{"cached": true})
			return true
		}
	}
	// Bound expensive authentication/connection work and attempts per account.
	attemptBudget, bucket := 30, "database-connect:"
	if observing {
		attemptBudget, bucket = 120, "database-observe:"
	}
	tag, e := s.db.Exec(ctx, `INSERT INTO pollybase_login_limits(id,window_started,attempts) VALUES($1,now(),1) ON CONFLICT(id) DO UPDATE SET attempts=CASE WHEN pollybase_login_limits.window_started<now()-interval '15 minutes' THEN 1 ELSE pollybase_login_limits.attempts+1 END,window_started=CASE WHEN pollybase_login_limits.window_started<now()-interval '15 minutes' THEN now() ELSE pollybase_login_limits.window_started END WHERE pollybase_login_limits.attempts<$2 OR pollybase_login_limits.window_started<now()-interval '15 minutes'`, bucket+user, attemptBudget)
	if e != nil {
		fail(w, 503, "Connection limits unavailable.")
		return true
	}
	if tag.RowsAffected() == 0 {
		fail(w, 429, "Too many database tests. Try again in 15 minutes.")
		return true
	}
	select {
	case s.hashes <- struct{}{}:
		defer func() { <-s.hashes }()
	default:
		fail(w, 429, "Connection service busy. Try again shortly.")
		return true
	}
	var v databaseInput
	var target databaseTarget
	if len(parts) == 6 {
		var encrypted []byte
		var adapter, host, db string
		e = s.db.QueryRow(ctx, "SELECT credentials,adapter,host,database_name FROM pollybase_database_connections WHERE id=$1 AND cluster_id=$2 AND user_id=$3", parts[4], cid, user).Scan(&encrypted, &adapter, &host, &db)
		if e != nil {
			fail(w, 404, "Database not found.")
			return true
		}
		uri, e := unsealDatabase(encrypted, cid)
		if e != nil {
			fail(w, 503, "Stored database credentials could not be decrypted.")
			return true
		}
		target = databaseTarget{URI: uri, Host: host, Database: db, Mongo: adapter == "mongo"}
	} else {
		r.Body = http.MaxBytesReader(w, r.Body, 16384)
		decoder := json.NewDecoder(r.Body)
		decoder.DisallowUnknownFields()
		if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") || decoder.Decode(&v) != nil {
			fail(w, 400, "Invalid database details.")
			return true
		}
		v.Name = strings.TrimSpace(v.Name)
		var e error
		target, e = parseDatabaseInput(v)
		if e != nil {
			fail(w, 400, e.Error())
			return true
		}
	}
	if len(parts) == 4 {
		if _, e := credentialKey(); e != nil {
			fail(w, 503, "Credential encryption is not configured. No credentials were saved.")
			return true
		}
	}
	telemetry := databaseTelemetry{Source: databaseMetricSource(target)}
	version, latency, capacity, e := probeDatabase(ctx, target, &telemetry)
	if e != nil {
		if len(parts) == 6 {
			_, _ = s.db.Exec(ctx, "UPDATE pollybase_database_connections SET status='unreachable' WHERE id=$1 AND cluster_id=$2 AND user_id=$3", parts[4], cid, user)
		}
		fail(w, 422, e.Error())
		return true
	}
	if len(version) > 120 {
		version = version[:120]
	}
	telemetry.Samples = []databaseTelemetrySample{{At: time.Now().UTC(), LatencyMS: latency, QueryCalls: telemetry.QueryCalls, ReplicationLagMS: telemetry.ReplicationLagMS}}
	telemetryJSON, _ := json.Marshal(telemetry)
	if len(parts) == 6 {
		_, e = s.db.Exec(ctx, "UPDATE pollybase_database_connections SET status='connected',server_version=$4,latency_ms=$5,verified_at=now(),capacity_bytes=$6,capacity_checked_at=now(),telemetry="+databaseTelemetryAppendSQL+" WHERE id=$1 AND cluster_id=$2 AND user_id=$3", parts[4], cid, user, version, latency, capacity, string(telemetryJSON))
		if e != nil {
			fail(w, 503, "Could not update verification result.")
			return true
		}
	}
	if len(parts) != 4 {
		respond(w, 200, map[string]any{"verified": true, "version": version, "latencyMs": latency, "capacityBytes": capacity})
		return true
	}
	encrypted, e := sealDatabase(target.URI, cid)
	if e != nil {
		fail(w, 503, "Could not encrypt credentials. Nothing was saved.")
		return true
	}
	tx, e := s.db.Begin(ctx)
	if e != nil {
		fail(w, 503, "Database unavailable.")
		return true
	}
	defer tx.Rollback(ctx)
	// Serialize saves for this owner so concurrent requests cannot exceed the plan quota.
	var owner string
	if e = tx.QueryRow(ctx, "SELECT id FROM pollybase_users WHERE id=$1 FOR UPDATE", user).Scan(&owner); e != nil {
		fail(w, 503, "Could not lock quota.")
		return true
	}
	if _, e = tx.Exec(ctx, "INSERT INTO pollybase_subscriptions(user_id) VALUES($1) ON CONFLICT DO NOTHING", user); e != nil {
		fail(w, 503, "Could not load subscription.")
		return true
	}
	var count, limit int
	if e = tx.QueryRow(ctx, "SELECT (SELECT count(*) FROM pollybase_database_connections WHERE user_id=$1),database_limit FROM pollybase_subscriptions WHERE user_id=$1", user).Scan(&count, &limit); e != nil {
		fail(w, 503, "Could not check database quota.")
		return true
	}
	if count >= limit {
		fail(w, 409, "Your account database quota has been reached.")
		return true
	}
	var connectionID string
	e = tx.QueryRow(ctx, "INSERT INTO pollybase_database_connections(cluster_id,user_id,name,adapter,region,host,database_name,credentials,server_version,latency_ms,capacity_bytes,capacity_checked_at,telemetry) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now(),$12) RETURNING id", cid, user, v.Name, v.Adapter, v.Region, target.Host, target.Database, encrypted, version, latency, capacity, string(telemetryJSON)).Scan(&connectionID)
	if e != nil {
		var pg *pgconn.PgError
		if errors.As(e, &pg) && pg.Code == "23505" {
			fail(w, 409, "A database with this display name already exists in the cluster.")
		} else {
			fail(w, 503, "Could not save database.")
		}
		return true
	}
	if e = tx.Commit(ctx); e != nil {
		fail(w, 503, "Could not save database.")
		return true
	}
	respond(w, 201, map[string]any{"id": connectionID, "verified": true, "latencyMs": latency})
	return true
}
