package main

import (
	"context"
	"encoding/json"
	"errors"
	"github.com/jackc/pgx/v5"
)

// Recreate a missing public projection only when a committed customer-side
// registry identifies this exact collection/table. Never replace an existing
// relation. The authoritative typed history remains on customer databases.
func (rt *shardRuntime) repairMissingTableProjection(ctx context.Context, collection, node string, spec shardTableSpec) error {
	conn, e := rt.open(ctx, node)
	if e != nil {
		return e
	}
	defer closeShard(conn)
	// Never hold a member registry lock while waiting for control heads: normal
	// publication locks heads before the member registry. Queue durable work
	// first, then acquire member locks, preserving that global lock order.
	var priorState, priorSchema, priorTable string
	if e = conn.QueryRow(ctx, "SELECT state,schema_name,table_name FROM pollybase_tables.registry WHERE collection_id=$1", collection).Scan(&priorState, &priorSchema, &priorTable); e != nil {
		return e
	}
	if priorState != "active" {
		return nil
	}
	if priorSchema != spec.Schema || priorTable != spec.Table {
		return errors.New("registered table identity changed")
	}
	var present bool
	if e = conn.QueryRow(ctx, "SELECT to_regclass($1) IS NOT NULL", spec.public()).Scan(&present); e != nil {
		return e
	}
	if present {
		return nil
	}
	if _, e = rt.db.Exec(ctx, "UPDATE pollybase_shard_heads h SET table_dirty=true FROM pollybase_shard_buckets b WHERE h.collection_id=$1 AND b.collection_id=h.collection_id AND b.bucket=h.bucket AND h.revision>0 AND NOT h.deleted AND $2=ANY(b.owners||coalesce(b.targets,'{}'::text[]))", collection, node); e != nil {
		return e
	}
	tx, e := conn.BeginTx(ctx, pgx.TxOptions{})
	if e != nil {
		return e
	}
	defer tx.Rollback(ctx)
	if _, e = tx.Exec(ctx, "SET LOCAL lock_timeout='4s';SET LOCAL statement_timeout='10s'"); e != nil {
		return e
	}
	var state, schema, table string
	if e = tx.QueryRow(ctx, "SELECT state,schema_name,table_name FROM pollybase_tables.registry WHERE collection_id=$1 FOR UPDATE", collection).Scan(&state, &schema, &table); e != nil {
		return e
	}
	if state != "active" {
		return nil
	}
	if schema != spec.Schema || table != spec.Table {
		return errors.New("registered table identity changed")
	}
	if _, e = tx.Exec(ctx, "SELECT pg_advisory_xact_lock(hashtextextended($1,0))", "table-ddl:"+spec.Schema+":"+spec.Table); e != nil {
		return e
	}
	var exists bool
	if e = tx.QueryRow(ctx, "SELECT to_regclass($1) IS NOT NULL", spec.public()).Scan(&exists); e != nil {
		return e
	}
	if exists {
		return nil
	}
	if _, e = tx.Exec(ctx, "CREATE SCHEMA IF NOT EXISTS "+pgx.Identifier{spec.Schema}.Sanitize()+"; CREATE TABLE "+spec.public()+" ("+spec.definitions(false)+",PRIMARY KEY("+pgx.Identifier{spec.Key}.Sanitize()+"))"); e != nil {
		return e
	}
	var roles []string
	if e = tx.QueryRow(ctx, `SELECT coalesce(array_agg(DISTINCT CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(a.grantee)) END),'{}'::text[]) FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE c.oid=$1::regclass AND a.grantee<>c.relowner`, spec.public()).Scan(&roles); e != nil {
		return e
	}
	for _, role := range roles {
		if _, e = tx.Exec(ctx, "REVOKE ALL ON TABLE "+spec.public()+" FROM "+role); e != nil {
			return e
		}
	}
	if _, e = tx.Exec(ctx, "CREATE TRIGGER pollybase_table_gateway_only BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE ON "+spec.public()+" FOR EACH STATEMENT EXECUTE FUNCTION pollybase_tables.guard_write('"+collection+"'); SELECT pg_notify('pgrst','reload schema')"); e != nil {
		return e
	}
	return tx.Commit(ctx)
}

func (s *server) repairMissingTableProjections(ctx context.Context) {
	rows, e := s.db.Query(ctx, "SELECT c.id,c.cluster_id,k.user_id,c.table_spec,(SELECT array_agg(connection_id::text) FROM pollybase_shard_members WHERE collection_id=c.id) FROM pollybase_shard_collections c JOIN pollybase_clusters k ON k.id=c.cluster_id JOIN pollybase_shard_imports i ON i.collection_id=c.id WHERE c.table_spec IS NOT NULL AND i.state='succeeded' AND "+activeShardPolicySQL)
	if e != nil {
		return
	}
	type item struct {
		id, cid, user string
		raw           []byte
		nodes         []string
	}
	items := []item{}
	for rows.Next() {
		var i item
		if rows.Scan(&i.id, &i.cid, &i.user, &i.raw, &i.nodes) != nil {
			rows.Close()
			return
		}
		items = append(items, i)
	}
	rows.Close()
	for _, i := range items {
		op, release, e := shardActivity(ctx, s.db, i.id)
		if e != nil {
			continue
		}
		var spec shardTableSpec
		if json.Unmarshal(i.raw, &spec) == nil {
			for _, node := range i.nodes {
				_ = s.shardRuntime(i.cid, i.user).repairMissingTableProjection(op, i.id, node, spec)
			}
		}
		release()
	}
}
