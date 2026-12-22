package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

type nativeColumn struct {
	Name       string `json:"name"`
	Type       string `json:"type"`
	NotNull    bool   `json:"notNull"`
	Primary    bool   `json:"primary"`
	UniqueSafe bool   `json:"uniqueSafe"`
	Builtin    bool   `json:"builtin"`
}
type nativeTable struct {
	Schema       string         `json:"schema"`
	Name         string         `json:"name"`
	OID          uint32         `json:"oid"`
	Kind         string         `json:"kind"`
	Owner        bool           `json:"owner"`
	RLS          bool           `json:"rls"`
	ForeignKeys  int            `json:"foreignKeys"`
	Triggers     int            `json:"triggers"`
	Dependents   int            `json:"dependents"`
	Primary      bool           `json:"primary"`
	Columns      []nativeColumn `json:"columns"`
	Definition   string         `json:"definition"`
	Distributed  bool           `json:"distributed"`
	Managed      bool           `json:"managed"`
	SuggestedKey string         `json:"suggestedKey"`
}
type nativeReport struct {
	Installed      bool          `json:"installed"`
	Available      bool          `json:"available"`
	Version        string        `json:"version"`
	Workers        int           `json:"workers"`
	Logical        bool          `json:"logical"`
	Online         bool          `json:"online"`
	WorkerTLS      bool          `json:"workerTlsVerified"`
	Coordinator    bool          `json:"coordinator"`
	Tables         []nativeTable `json:"tables"`
	Blockers       []string      `json:"blockers"`
	FunctionSchema string        `json:"-"`
}
type nativePlan struct {
	ConnectionID       string   `json:"connectionId"`
	Schema             string   `json:"schema"`
	Table              string   `json:"table"`
	Column             string   `json:"column"`
	ShardCount         int      `json:"shardCount"`
	Ready              bool     `json:"ready"`
	AlreadyDistributed bool     `json:"alreadyDistributed"`
	Fingerprint        string   `json:"fingerprint"`
	Blockers           []string `json:"blockers"`
}

// Quoted or escaped conninfo needs operator review rather than a partial parse.
func nativeTLSVerified(value string) bool {
	if strings.ContainsAny(value, "'\"\\") {
		return false
	}
	mode := ""
	for _, field := range strings.Fields(value) {
		key, setting, ok := strings.Cut(field, "=")
		if !ok {
			return false
		}
		if key == "sslmode" {
			mode = setting
		}
	}
	return mode == "verify-full"
}

func nativeSchemaAllowed(schema string) bool {
	if schema == "" || len(schema) > 63 || strings.HasPrefix(schema, "pg_") || strings.HasPrefix(schema, "pollybase_") || strings.HasPrefix(schema, "supabase_") {
		return false
	}
	return !allowed(schema, "information_schema", "auth", "storage", "realtime", "extensions", "vault", "graphql", "graphql_public", "cron", "net")
}

const nativeTablesSQL = `SELECT coalesce(jsonb_agg(t ORDER BY t.schema,t.name),'[]'::jsonb) FROM (
 SELECT n.nspname AS schema,c.relname AS name,c.oid::bigint AS oid,c.relkind::text AS kind,pg_has_role(c.relowner,'USAGE') AS owner,c.relrowsecurity OR c.relforcerowsecurity AS rls,
 (SELECT count(*) FROM pg_constraint k WHERE k.contype='f' AND (k.conrelid=c.oid OR k.confrelid=c.oid)) AS "foreignKeys",
 (SELECT count(*) FROM pg_trigger g WHERE g.tgrelid=c.oid AND NOT g.tgisinternal) AS triggers,
 (SELECT count(DISTINCT v.oid) FROM pg_depend d JOIN pg_rewrite r ON r.oid=d.objid JOIN pg_class v ON v.oid=r.ev_class WHERE d.refobjid=c.oid AND v.oid<>c.oid AND v.relkind IN ('v','m')) AS dependents,
 EXISTS(SELECT 1 FROM pg_index i WHERE i.indrelid=c.oid AND i.indisprimary AND i.indisvalid) AS "primary",
 coalesce((SELECT jsonb_agg(jsonb_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod),'notNull',a.attnotnull,'primary',EXISTS(SELECT 1 FROM pg_index i WHERE i.indrelid=c.oid AND i.indisprimary AND EXISTS(SELECT 1 FROM unnest(i.indkey) WITH ORDINALITY key(attnum,pos) WHERE key.pos<=i.indnkeyatts AND key.attnum=a.attnum)),'uniqueSafe',NOT EXISTS(SELECT 1 FROM pg_index i WHERE i.indrelid=c.oid AND i.indisunique AND (NOT EXISTS(SELECT 1 FROM unnest(i.indkey) WITH ORDINALITY key(attnum,pos) WHERE key.pos<=i.indnkeyatts AND key.attnum=a.attnum) OR i.indexprs IS NOT NULL OR i.indpred IS NOT NULL)),'builtin',p.typnamespace='pg_catalog'::regnamespace)) FROM pg_attribute a JOIN pg_type p ON p.oid=a.atttypid WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped),'[]'::jsonb) AS columns,
 md5(coalesce((SELECT jsonb_agg(jsonb_build_array(a.attnum,a.attname,a.atttypid,a.atttypmod,a.attnotnull,a.attidentity,a.attgenerated,pg_get_expr(d.adbin,d.adrelid)) ORDER BY a.attnum)::text FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped),'')||coalesce((SELECT string_agg(pg_get_indexdef(i.indexrelid),'|' ORDER BY i.indexrelid) FROM pg_index i WHERE i.indrelid=c.oid),'')) AS definition
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind IN ('r','p') AND n.nspname !~ '^pg_' AND n.nspname<>'information_schema' AND n.nspname !~ '^(pollybase_|supabase_)' AND n.nspname NOT IN ('auth','storage','realtime','extensions','vault','graphql','graphql_public','cron','net') AND c.relname !~ '^pollybase_' ORDER BY n.nspname,c.relname LIMIT 128
 ) t`

func inspectNativeSQL(ctx context.Context, conn shardConnection) (nativeReport, error) {
	report := nativeReport{Tables: []nativeTable{}, Blockers: []string{}}
	var wal string
	if err := conn.QueryRow(ctx, "SELECT coalesce((SELECT extversion FROM pg_extension WHERE extname='citus'),''),EXISTS(SELECT 1 FROM pg_available_extensions WHERE name='citus'),current_setting('wal_level')").Scan(&report.Version, &report.Available, &wal); err != nil {
		return report, err
	}
	report.Installed = report.Version != ""
	report.Logical = wal == "logical"
	var raw []byte
	if err := conn.QueryRow(ctx, nativeTablesSQL).Scan(&raw); err != nil {
		return report, err
	}
	if err := json.Unmarshal(raw, &report.Tables); err != nil {
		return report, fmt.Errorf("table catalog unavailable: %w", err)
	}
	filtered := []nativeTable{}
	for _, table := range report.Tables {
		if !nativeSchemaAllowed(table.Schema) {
			continue
		}
		for _, name := range []string{"tenant_id", "device_id", "account_id", "organization_id", "id"} {
			for _, column := range table.Columns {
				if column.Name == name && column.Primary && column.NotNull && column.UniqueSafe && column.Builtin {
					table.SuggestedKey = name
					break
				}
			}
			if table.SuggestedKey != "" {
				break
			}
		}
		if table.SuggestedKey == "" {
			for _, column := range table.Columns {
				if column.Primary && column.NotNull && column.UniqueSafe && column.Builtin {
					table.SuggestedKey = column.Name
					break
				}
			}
		}
		filtered = append(filtered, table)
	}
	report.Tables = filtered
	if !report.Installed {
		report.Blockers = append(report.Blockers, "Citus is not installed on this connection. Connect a Citus coordinator; an ordinary provider connection cannot route distributed SQL.")
		return report, nil
	}
	var online bool
	if err := conn.QueryRow(ctx, "SELECT n.nspname,EXISTS(SELECT 1 FROM pg_proc p WHERE p.proname='create_distributed_table_concurrently' AND p.pronamespace=e.extnamespace) FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE e.extname='citus'").Scan(&report.FunctionSchema, &online); err != nil {
		return report, err
	}
	report.Online = online
	if err := conn.QueryRow(ctx, "SELECT citus_is_coordinator(),(SELECT count(*) FROM pg_dist_node WHERE groupid>0 AND isactive AND shouldhaveshards AND noderole='primary')").Scan(&report.Coordinator, &report.Workers); err != nil {
		return report, err
	}
	var nodeTLS string
	if err := conn.QueryRow(ctx, "SELECT coalesce(current_setting('citus.node_conninfo',true),'')").Scan(&nodeTLS); err != nil {
		return report, err
	}
	report.WorkerTLS = nativeTLSVerified(nodeTLS)
	if !report.WorkerTLS {
		report.Blockers = append(report.Blockers, "Automatic distribution requires verified worker TLS. Configure sslmode=verify-full in citus.node_conninfo or review the deployment outside automatic mode.")
	}
	var managed []byte
	if err := conn.QueryRow(ctx, "SELECT coalesce(jsonb_object_agg(logicalrelid::oid::text,partmethod::text),'{}'::jsonb) FROM pg_dist_partition").Scan(&managed); err != nil {
		return report, err
	}
	var methods map[string]string
	if json.Unmarshal(managed, &methods) != nil {
		return report, errors.New("distribution catalog unavailable")
	}
	for index := range report.Tables {
		method, ok := methods[fmt.Sprint(report.Tables[index].OID)]
		report.Tables[index].Managed = ok
		report.Tables[index].Distributed = method == "h"
	}
	if !report.Coordinator {
		report.Blockers = append(report.Blockers, "This connection is a worker, not the SQL coordinator.")
	}
	if report.Workers < 2 {
		report.Blockers = append(report.Blockers, "Register at least two active Citus worker primaries on the coordinator.")
	}
	if !report.Logical {
		report.Blockers = append(report.Blockers, "Online distribution requires logical replication settings on the Citus cluster.")
	}
	if !report.Online {
		report.Blockers = append(report.Blockers, "This Citus installation does not expose online table distribution.")
	}
	return report, nil
}

func makeNativePlan(connection string, report nativeReport, schema, table, column string, shards int) nativePlan {
	plan := nativePlan{ConnectionID: connection, Schema: schema, Table: table, Column: column, ShardCount: shards, Blockers: append([]string{}, report.Blockers...)}
	if (!report.Installed || !report.Coordinator || !report.Online || !report.Logical || !report.WorkerTLS || report.Workers < 2) && len(plan.Blockers) == 0 {
		plan.Blockers = append(plan.Blockers, "A Citus coordinator with online distribution, logical replication and at least two workers is required.")
	}

	if !nativeSchemaAllowed(schema) || table == "" || len(table) > 63 || column == "" || len(column) > 63 {
		plan.Blockers = append(plan.Blockers, "Select an application table and its distribution column.")
	}
	if shards < 16 || shards > 4096 || shards&(shards-1) != 0 {
		plan.Blockers = append(plan.Blockers, "Shard count must be a power of two from 16 to 4096.")
	}
	var selected *nativeTable
	for index := range report.Tables {
		if report.Tables[index].Schema == schema && report.Tables[index].Name == table {
			selected = &report.Tables[index]
			break
		}
	}
	if selected == nil {
		plan.Blockers = append(plan.Blockers, "Table is not in the inspected application catalog.")
		return plan
	}
	plan.AlreadyDistributed = selected.Distributed
	if selected.Managed && !selected.Distributed {
		plan.Blockers = append(plan.Blockers, "The table already has local/reference Citus metadata. Review it before automatic conversion.")
	}
	if selected.Kind != "r" {
		plan.Blockers = append(plan.Blockers, "Partitioned tables require a separate partition-aware migration plan.")
	}
	if !selected.Owner {
		plan.Blockers = append(plan.Blockers, "The connection role must own the table.")
	}
	if selected.RLS {
		plan.Blockers = append(plan.Blockers, "Row-level-security policies require a reviewed distributed security design.")
	}
	if selected.ForeignKeys > 0 {
		plan.Blockers = append(plan.Blockers, "Foreign-key relationships require a coordinated colocation/reference-table migration plan.")
	}
	if selected.Triggers > 0 {
		plan.Blockers = append(plan.Blockers, "User triggers require a reviewed distributed trigger design.")
	}
	if selected.Dependents > 0 {
		plan.Blockers = append(plan.Blockers, "Dependent views require a reviewed migration plan.")
	}
	if !selected.Primary {
		plan.Blockers = append(plan.Blockers, "A primary key/replica identity is required to preserve concurrent updates and deletes.")
	}
	valid := false
	for _, value := range selected.Columns {
		if value.Name == column {
			valid = value.Primary && value.NotNull && value.UniqueSafe && value.Builtin
		}
	}
	if !valid {
		plan.Blockers = append(plan.Blockers, "Choose a non-null built-in primary-key column included in every unique index.")
	}
	if plan.AlreadyDistributed {
		plan.Blockers = append(plan.Blockers, "This table is already distributed; use the coordinator for queries and native rebalancing for new workers.")
	}
	signature, _ := json.Marshal(struct {
		Connection, Version string
		Workers, Shards     int
		Table               nativeTable
		Column              string
	}{connection, report.Version, report.Workers, shards, *selected, column})
	plan.Fingerprint = shardDigest(signature)
	plan.Ready = len(plan.Blockers) == 0
	return plan
}

func (s *server) nativeSQLAPI(w http.ResponseWriter, r *http.Request, user string) bool {
	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(parts) < 4 || parts[0] != "api" || parts[1] != "clusters" || parts[3] != "sql-sharding" {
		return false
	}
	cid := parts[2]
	var owned bool
	if !uuidPattern.MatchString(cid) || s.db.QueryRow(r.Context(), "SELECT EXISTS(SELECT 1 FROM pollybase_clusters WHERE id=$1 AND user_id=$2)", cid, user).Scan(&owned) != nil || !owned {
		fail(w, 404, "Cluster not found.")
		return true
	}
	if !s.allowClusterConnection(w, r, cid) {
		return true
	}
	if len(parts) == 5 && parts[4] == "jobs" && r.Method == "GET" {
		var raw []byte
		if s.db.QueryRow(r.Context(), "SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'connectionId',connection_id,'schema',schema_name,'table',table_name,'column',distribution_column,'state',state,'message',message,'createdAt',created_at) ORDER BY created_at DESC),'[]'::jsonb) FROM (SELECT * FROM pollybase_native_sql_jobs WHERE cluster_id=$1 ORDER BY created_at DESC LIMIT 32) j", cid).Scan(&raw) != nil {
			fail(w, 503, "Native SQL jobs unavailable.")
			return true
		}
		respond(w, 200, map[string]any{"jobs": json.RawMessage(raw)})
		return true
	}
	var input struct {
		JobID        string `json:"jobId"`
		ConnectionID string `json:"connectionId"`
		Schema       string `json:"schema"`
		Table        string `json:"table"`
		Column       string `json:"column"`
		Shards       int    `json:"shardCount"`
		Fingerprint  string `json:"fingerprint"`
	}
	if r.Method == "GET" {
		input.ConnectionID = r.URL.Query().Get("connectionId")
	} else if !strictShardJSON(w, r, &input) {
		return true
	}
	if !uuidPattern.MatchString(input.ConnectionID) {
		fail(w, 400, "Choose a registered PostgreSQL coordinator connection.")
		return true
	}
	var exists bool
	if s.db.QueryRow(r.Context(), "SELECT EXISTS(SELECT 1 FROM pollybase_database_connections WHERE id=$1 AND cluster_id=$2 AND user_id=$3 AND adapter<>'mongo')", input.ConnectionID, cid, user).Scan(&exists) != nil || !exists {
		fail(w, 404, "Connection not found.")
		return true
	}
	select {
	case shardGatewaySlots <- struct{}{}:
		defer func() { <-shardGatewaySlots }()
	default:
		fail(w, 429, "Database inspection is busy.")
		return true
	}
	conn, err := s.shardRuntime(cid, user).open(r.Context(), input.ConnectionID)
	if err != nil {
		fail(w, 503, "Could not open a verified coordinator connection.")
		return true
	}
	defer closeShard(conn)
	report, err := inspectNativeSQL(r.Context(), conn)
	if err != nil {
		fail(w, 503, "Could not inspect native SQL capabilities.")
		return true
	}
	if len(parts) == 5 && parts[4] == "reconcile" && r.Method == "POST" {
		if !uuidPattern.MatchString(input.JobID) {
			fail(w, 400, "Choose a native SQL job.")
			return true
		}
		var schema, table, state string
		if s.db.QueryRow(r.Context(), "SELECT schema_name,table_name,state FROM pollybase_native_sql_jobs WHERE id=$1 AND cluster_id=$2 AND connection_id=$3", input.JobID, cid, input.ConnectionID).Scan(&schema, &table, &state) != nil {
			fail(w, 404, "Job not found.")
			return true
		}
		if state != "needs_review" {
			fail(w, 409, "Only uncertain operations need reconciliation.")
			return true
		}
		var running bool
		if conn.QueryRow(r.Context(), "SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE application_name=$1)", "pollybase-native-sql:"+input.JobID).Scan(&running) != nil {
			fail(w, 503, "Could not verify coordinator activity.")
			return true
		}
		if running {
			fail(w, 409, "The original coordinator session is still present; inspect it before retrying.")
			return true
		}
		resolved, message := "needs_review", "Intermediate Citus metadata remains; a database administrator must review it."
		if report.Installed {
			for _, value := range report.Tables {
				if value.Schema == schema && value.Name == table {
					if value.Distributed {
						resolved = "succeeded"
						message = "Reconciled: the coordinator reports a distributed table."
					} else if !value.Managed {
						resolved = "failed"
						message = "Reconciled: the table remains local and no original native session is present. Run a fresh check before retrying."
					}
				}
			}
		}
		_, err = s.db.Exec(r.Context(), "UPDATE pollybase_native_sql_jobs SET state=$2,message=$3,updated_at=now() WHERE id=$1 AND state='needs_review'", input.JobID, resolved, message)
		if err != nil {
			fail(w, 503, "Could not save reconciliation result.")
			return true
		}
		respond(w, 200, map[string]any{"state": resolved, "message": message})
		return true
	}

	if len(parts) == 4 && r.Method == "GET" {
		respond(w, 200, report)
		return true
	}
	if len(parts) == 5 && parts[4] == "check" && r.Method == "POST" {
		respond(w, 200, makeNativePlan(input.ConnectionID, report, input.Schema, input.Table, input.Column, input.Shards))
		return true
	}
	if len(parts) == 5 && parts[4] == "jobs" && r.Method == "POST" {
		plan := makeNativePlan(input.ConnectionID, report, input.Schema, input.Table, input.Column, input.Shards)
		if !plan.Ready || plan.Fingerprint != input.Fingerprint {
			respond(w, 409, map[string]any{"error": "Table or cluster is not ready, or the reviewed plan changed. Run the check again.", "plan": plan})
			return true
		}
		job := id()
		_, err = s.db.Exec(r.Context(), "INSERT INTO pollybase_native_sql_jobs(id,cluster_id,connection_id,schema_name,table_name,distribution_column,shard_count,plan_fingerprint) VALUES($1,$2,$3,$4,$5,$6,$7,$8)", job, cid, input.ConnectionID, input.Schema, input.Table, input.Column, input.Shards, plan.Fingerprint)
		if err != nil {
			fail(w, 409, "A native operation is already queued or running for this coordinator.")
			return true
		}
		respond(w, 202, map[string]any{"id": job, "state": "queued"})
		return true
	}
	fail(w, 405, "Unsupported native SQL action.")
	return true
}

func (s *server) runNativeSQLWorker(ctx context.Context) {
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
		_, _ = s.db.Exec(ctx, "UPDATE pollybase_native_sql_jobs SET state='needs_review',message='Worker lease expired. Inspect coordinator status before retrying; the native operation may have partially changed Citus metadata.',updated_at=now() WHERE state='running' AND lease_until<now()")
		tx, err := s.db.Begin(ctx)
		if err != nil {
			continue
		}
		var job, cid, node, schema, table, column, fingerprint, user string
		var shards int
		err = tx.QueryRow(ctx, "SELECT j.id,j.cluster_id,j.connection_id,j.schema_name,j.table_name,j.distribution_column,j.shard_count,j.plan_fingerprint,c.user_id FROM pollybase_native_sql_jobs j JOIN pollybase_clusters c ON c.id=j.cluster_id WHERE j.state='queued' ORDER BY j.created_at FOR UPDATE OF j SKIP LOCKED LIMIT 1").Scan(&job, &cid, &node, &schema, &table, &column, &shards, &fingerprint, &user)
		if err != nil {
			_ = tx.Rollback(ctx)
			continue
		}
		token := id()
		_, err = tx.Exec(ctx, "UPDATE pollybase_native_sql_jobs SET state='running',lease_token=$2,lease_until=now()+interval '90 seconds',updated_at=now() WHERE id=$1", job, token)
		if err != nil {
			_ = tx.Rollback(ctx)
			continue
		}
		if tx.Commit(ctx) != nil {
			continue
		}
		operation, stop := context.WithTimeout(ctx, 4*time.Hour)
		finished := make(chan struct{})
		go func() {
			beat := time.NewTicker(15 * time.Second)
			defer beat.Stop()
			for {
				select {
				case <-finished:
					return
				case <-operation.Done():
					return
				case <-beat.C:
					tag, e := s.db.Exec(operation, "UPDATE pollybase_native_sql_jobs SET lease_until=now()+interval '90 seconds',updated_at=now() WHERE id=$1 AND lease_token=$2 AND state='running'", job, token)
					if e != nil || tag.RowsAffected() != 1 {
						stop()
						return
					}
				}
			}
		}()
		err = s.executeNativeDistribution(operation, cid, user, node, schema, table, column, shards, fingerprint, job)
		close(finished)
		stop()
		state, message := "succeeded", "Table distribution completed. Query the table through this coordinator's PostgreSQL connection."
		if err != nil {
			state = "needs_review"
			message = "Native distribution could not be verified. Inspect coordinator logs and run a fresh readiness check before retrying; source metadata may have changed."
		}
		result, done := context.WithTimeout(context.Background(), 5*time.Second)
		_, _ = s.db.Exec(result, "UPDATE pollybase_native_sql_jobs SET state=$3,message=$4,lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=$1 AND lease_token=$2 AND state='running'", job, token, state, message)
		done()
	}
}
func (s *server) executeNativeDistribution(ctx context.Context, cid, user, node, schema, table, column string, shards int, fingerprint, job string) error {
	conn, err := s.shardRuntime(cid, user).open(ctx, node)
	if err != nil {
		return err
	}
	defer closeShard(conn)
	report, err := inspectNativeSQL(ctx, conn)
	if err != nil {
		return err
	}
	plan := makeNativePlan(node, report, schema, table, column, shards)
	if !plan.Ready || plan.Fingerprint != fingerprint {
		return errors.New("native table plan changed")
	}
	return applyNativeDistribution(ctx, conn, report, schema, table, column, shards, job)
}

func applyNativeDistribution(ctx context.Context, conn shardConnection, report nativeReport, schema, table, column string, shards int, job string) error {
	var err error
	// This Citus function requires autocommit. Never wrap it in a PostgreSQL
	// transaction or replace it with a blocking fallback when capabilities differ.
	if _, err = conn.Exec(ctx, "SELECT set_config('application_name',$1,false)", "pollybase-native-sql:"+job); err != nil {
		return err
	}
	defer func() {
		cleanup, done := context.WithTimeout(context.Background(), 2*time.Second)
		defer done()
		_, _ = conn.Exec(cleanup, "RESET application_name")
	}()
	var oid uint32
	for _, value := range report.Tables {
		if value.Schema == schema && value.Name == table {
			oid = value.OID
		}
	}
	if oid == 0 {
		return errors.New("reviewed table disappeared")
	}
	function := pgx.Identifier{report.FunctionSchema, "create_distributed_table_concurrently"}.Sanitize()
	_, err = conn.Exec(ctx, "SELECT "+function+"($1::oid::regclass,$2::text,colocate_with => 'none',shard_count => $3::integer)", oid, column, shards)
	if err != nil {
		return err
	}
	var distributed bool
	// Online conversion replaces the local relation during cutover. Its OID can
	// therefore change even though the reviewed table was converted correctly.
	qualified := pgx.Identifier{schema, table}.Sanitize()
	if err = conn.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM pg_dist_partition WHERE logicalrelid=$1::regclass AND partmethod='h')", qualified).Scan(&distributed); err != nil {
		return err
	}
	if !distributed {
		return errors.New("distribution was not verified")
	}
	return nil
}
