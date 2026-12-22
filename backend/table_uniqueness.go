package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

type tableUnique struct {
	Name             string   `json:"name"`
	Columns          []string `json:"columns"`
	NullsNotDistinct bool     `json:"nullsNotDistinct"`
}

// Only plain, valid btree unique keys with the column's default comparison
// semantics are portable. Expression/partial/custom-opclass indexes remain
// blocked rather than silently changing what equality means.
func inspectTableUniques(ctx context.Context, conn interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, oid uint32) ([]tableUnique, error) {
	var raw []byte
	e := conn.QueryRow(ctx, `SELECT coalesce(jsonb_agg(jsonb_build_object('name',x.relname,'columns',(SELECT jsonb_agg(a.attname ORDER BY k.pos) FROM unnest(i.indkey) WITH ORDINALITY k(attnum,pos) JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.attnum WHERE k.pos<=i.indnkeyatts),'nullsNotDistinct',coalesce((to_jsonb(i)->>'indnullsnotdistinct')::boolean,false),'supported',i.indisvalid AND i.indisready AND i.indpred IS NULL AND i.indexprs IS NULL AND m.amname='btree' AND NOT EXISTS(SELECT 1 FROM unnest(i.indclass) WITH ORDINALITY k(opclass,pos) JOIN pg_opclass o ON o.oid=k.opclass WHERE k.pos<=i.indnkeyatts AND NOT o.opcdefault) AND NOT EXISTS(SELECT 1 FROM unnest(i.indkey) WITH ORDINALITY k(attnum,pos) JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.attnum WHERE k.pos<=i.indnkeyatts AND i.indcollation[(k.pos-1)::int]<>a.attcollation)) ORDER BY x.relname),'[]'::jsonb) FROM pg_index i JOIN pg_class x ON x.oid=i.indexrelid JOIN pg_am m ON m.oid=x.relam WHERE i.indrelid=$1 AND i.indisunique AND NOT i.indisprimary`, oid).Scan(&raw)
	if e != nil {
		return nil, e
	}
	var found []struct {
		Name             string   `json:"name"`
		Columns          []string `json:"columns"`
		NullsNotDistinct bool     `json:"nullsNotDistinct"`
		Supported        bool     `json:"supported"`
	}
	if e = json.Unmarshal(raw, &found); e != nil {
		return nil, e
	}
	if len(found) > 16 {
		return nil, errors.New("table sharding supports at most 16 additional unique keys")
	}
	keys := []tableUnique{}
	for _, key := range found {
		if !key.Supported || len(key.Columns) == 0 {
			return nil, fmt.Errorf("unique index %q requires a separate migration: expression, partial or custom comparison indexes are not supported", key.Name)
		}
		keys = append(keys, tableUnique{key.Name, key.Columns, key.NullsNotDistinct})
	}
	return keys, nil
}

func sameTableUniqueDefinition(a, b []tableUnique) bool {
	x, _ := json.Marshal(a)
	y, _ := json.Marshal(b)
	if len(a) == 0 && len(b) == 0 {
		return true
	}
	return string(x) == string(y)
}

func destinationUniqueCompatible(source, destination []tableUnique) bool {
	signature := func(key tableUnique) string { key.Name = ""; raw, _ := json.Marshal(key); return string(raw) }
	allowed := map[string]bool{}
	for _, key := range source {
		allowed[signature(key)] = true
	}
	for _, key := range destination {
		if !allowed[signature(key)] {
			return false
		}
	}
	return true
}
func tableUniqueRelation(collection string) string {
	return pgx.Identifier{tablePrivate(collection, "pollybase_u_")}.Sanitize()
}
func tableUniqueIndex(collection string, index int) string {
	return fmt.Sprintf("pbu_%s_%d", strings.ReplaceAll(collection, "-", ""), index)
}

// The control plane retains constraint definitions only. Values and native
// PostgreSQL unique indexes live on the customer's designated source database.
func createTableUniqueRegistry(ctx context.Context, tx pgx.Tx, collection string, spec shardTableSpec) error {
	return nil
}

func remoteTableUniqueRelation(collection string) string { return tableQualified(collection, "u_") }

func ensureRemoteTableUniques(ctx context.Context, tx pgx.Tx, collection string, spec shardTableSpec) error {
	columns := map[string]bool{}
	for _, key := range spec.Uniques {
		for _, column := range key.Columns {
			columns[column] = true
		}
	}
	defs := []string{"_pb_key text PRIMARY KEY"}
	for _, column := range spec.Columns {
		if columns[column.Name] {
			defs = append(defs, pgx.Identifier{column.Name}.Sanitize()+" "+column.Type)
		}
	}
	for index, key := range spec.Uniques {
		quoted := []string{}
		for _, column := range key.Columns {
			quoted = append(quoted, pgx.Identifier{column}.Sanitize())
		}
		nulls := ""
		if key.NullsNotDistinct {
			nulls = " NULLS NOT DISTINCT"
		}
		defs = append(defs, "CONSTRAINT "+pgx.Identifier{tableUniqueIndex(collection, index)}.Sanitize()+" UNIQUE"+nulls+" ("+strings.Join(quoted, ",")+")")
	}
	if _, e := tx.Exec(ctx, "CREATE SCHEMA IF NOT EXISTS pollybase_tables; CREATE TABLE IF NOT EXISTS pollybase_tables.unique_pending(collection_id uuid PRIMARY KEY,record_key text NOT NULL); CREATE TABLE IF NOT EXISTS "+remoteTableUniqueRelation(collection)+" ("+strings.Join(defs, ",")+")"); e != nil {
		return e
	}
	for _, relation := range []string{remoteTableUniqueRelation(collection), "pollybase_tables.unique_pending"} {
		var roles []string
		if e := tx.QueryRow(ctx, `SELECT coalesce(array_agg(DISTINCT CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(a.grantee)) END),'{}'::text[]) FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE c.oid=$1::regclass AND a.grantee<>c.relowner`, relation).Scan(&roles); e != nil {
			return e
		}
		for _, role := range roles {
			if _, e := tx.Exec(ctx, "REVOKE ALL ON TABLE "+relation+" FROM "+role); e != nil {
				return e
			}
		}
	}
	return nil
}

func putRemoteTableUnique(ctx context.Context, tx pgx.Tx, collection, key string, payload []byte, deleted bool, spec shardTableSpec) error {
	relation := remoteTableUniqueRelation(collection)
	if deleted {
		_, e := tx.Exec(ctx, "DELETE FROM "+relation+" WHERE _pb_key=$1", key)
		return e
	}
	uniqueColumns := map[string]bool{}
	for _, u := range spec.Uniques {
		for _, name := range u.Columns {
			uniqueColumns[name] = true
		}
	}
	columns, values, updates := []string{}, []string{}, []string{}
	for _, column := range spec.Columns {
		if uniqueColumns[column.Name] {
			q := pgx.Identifier{column.Name}.Sanitize()
			columns = append(columns, q)
			values = append(values, "r."+q)
			updates = append(updates, q+"=excluded."+q)
		}
	}
	_, e := tx.Exec(ctx, "INSERT INTO "+relation+" (_pb_key,"+strings.Join(columns, ",")+") SELECT $1,"+strings.Join(values, ",")+" FROM jsonb_populate_record(NULL::"+relation+",$2::jsonb) r ON CONFLICT (_pb_key) DO UPDATE SET "+strings.Join(updates, ","), key, string(payload))
	var pg *pgconn.PgError
	if errors.As(e, &pg) && pg.Code == "23505" {
		for index, u := range spec.Uniques {
			if pg.ConstraintName == tableUniqueIndex(collection, index) {
				return fmt.Errorf("unique constraint violated: %s", u.Name)
			}
		}
		return errors.New("unique constraint violated in this sharded table")
	}
	return e
}

// The caller holds the control-plane collection uniqueness advisory lock until
// its head/receipt transaction ends. A durable customer-side pending key bridges
// the remote claim commit and control commit. Before any subsequent reservation,
// reconcile that one key against the committed head, restoring its prior claim
// after rollback or retaining the new claim after success. Thus crashes cannot
// release an old value or permanently leak an uncommitted reservation.
func (rt *shardRuntime) reserveTableUniques(ctx context.Context, control pgx.Tx, collection, key string, payload []byte, deleted bool, spec shardTableSpec) error {
	if len(spec.Uniques) == 0 {
		return nil
	}
	conn, e := rt.open(ctx, spec.SourceID)
	if e != nil {
		return e
	}
	defer closeShard(conn)
	tx, e := conn.BeginTx(ctx, pgx.TxOptions{})
	if e != nil {
		return e
	}
	defer tx.Rollback(ctx)
	if _, e = tx.Exec(ctx, "SET LOCAL lock_timeout='4s';SET LOCAL statement_timeout='15s'"); e != nil {
		return e
	}
	if e = ensureRemoteTableUniques(ctx, tx, collection, spec); e != nil {
		return e
	}
	var legacy bool
	if e = control.QueryRow(ctx, "SELECT to_regclass($1) IS NOT NULL", tableUniqueRelation(collection)).Scan(&legacy); e != nil {
		return e
	}
	if legacy {
		// Upgrade the old registry without discarding uniqueness protection. Raw
		// values travel only in memory to the customer's database, then the old
		// control relation is removed in the same serialized control transaction.
		if _, e = tx.Exec(ctx, "TRUNCATE "+remoteTableUniqueRelation(collection)); e != nil {
			return e
		}
		rows, err := control.Query(ctx, "SELECT _pb_key,to_jsonb(t)-'_pb_collection'-'_pb_key' FROM "+tableUniqueRelation(collection)+" t")
		if err != nil {
			return err
		}
		for rows.Next() {
			var k string
			var raw []byte
			if e = rows.Scan(&k, &raw); e != nil {
				break
			}
			if e = putRemoteTableUnique(ctx, tx, collection, k, raw, false, spec); e != nil {
				break
			}
		}
		if e == nil {
			e = rows.Err()
		}
		rows.Close()
		if e != nil {
			return e
		}
		if _, e = tx.Exec(ctx, "DELETE FROM pollybase_tables.unique_pending WHERE collection_id=$1", collection); e != nil {
			return e
		}
	}
	var pending string
	e = tx.QueryRow(ctx, "SELECT record_key FROM pollybase_tables.unique_pending WHERE collection_id=$1 FOR UPDATE", collection).Scan(&pending)
	if e == nil {
		var revision int64
		var digest string
		var removed bool
		var owners []string
		err := control.QueryRow(ctx, "SELECT h.revision,h.digest,h.deleted,b.owners FROM pollybase_shard_heads h JOIN pollybase_shard_buckets b USING(collection_id,bucket) WHERE h.collection_id=$1 AND h.record_key=$2", collection, pending).Scan(&revision, &digest, &removed, &owners)
		var raw []byte
		if errors.Is(err, pgx.ErrNoRows) || err == nil && (revision == 0 || removed) {
			removed = true
		} else if err != nil {
			return err
		} else {
			// The import worker and this reservation may already occupy both
			// source-pool connections. Reuse this transaction's connection when
			// the source owns the committed version; do not wait for a third.
			var record shardRecord
			valid := false
			others := []string{}
			for _, owner := range owners {
				if owner == spec.SourceID {
					record, err = rt.readTableVersion(ctx, conn, collection, pending, revision, spec)
					valid = err == nil && !record.deleted && record.digest == digest && shardDigest(record.payload) == digest
				} else {
					others = append(others, owner)
				}
			}
			if !valid {
				record, err = rt.readCopies(ctx, collection, pending, revision, digest, others)
				if err != nil {
					return err
				}
			}
			raw = record.payload
		}
		if e = putRemoteTableUnique(ctx, tx, collection, pending, raw, removed, spec); e != nil {
			return e
		}
	} else if !errors.Is(e, pgx.ErrNoRows) {
		return e
	}
	if key != "" {
		if e = putRemoteTableUnique(ctx, tx, collection, key, payload, deleted, spec); e != nil {
			return e
		}
		if _, e = tx.Exec(ctx, "INSERT INTO pollybase_tables.unique_pending(collection_id,record_key) VALUES($1,$2) ON CONFLICT(collection_id) DO UPDATE SET record_key=excluded.record_key", collection, key); e != nil {
			return e
		}
	} else {
		if _, e = tx.Exec(ctx, "DELETE FROM pollybase_tables.unique_pending WHERE collection_id=$1", collection); e != nil {
			return e
		}
	}
	if e = tx.Commit(ctx); e != nil {
		return errors.New("uniqueness reservation outcome uncertain; retry with the same idempotency key")
	}
	if legacy {
		_, e = control.Exec(ctx, "DROP TABLE "+tableUniqueRelation(collection))
		return e
	}
	return nil
}

// Remove pre-upgrade value registries after verified customer-side transfer.
// Failures leave the old registry intact and are retried; no customer rows are
// deleted or copied into a new control-plane table.
func (s *server) migrateTableUniqueResidency(ctx context.Context) error {
	rows, e := s.db.Query(ctx, `SELECT c.id,c.cluster_id,k.user_id,c.table_spec FROM pollybase_shard_collections c JOIN pollybase_clusters k ON k.id=c.cluster_id WHERE c.table_spec IS NOT NULL AND to_regclass(quote_ident('pollybase_u_'||replace(c.id::text,'-',''))) IS NOT NULL LIMIT 8`)
	if e != nil {
		return e
	}
	type item struct {
		id, cid, user string
		raw           []byte
	}
	items := []item{}
	for rows.Next() {
		var i item
		if e = rows.Scan(&i.id, &i.cid, &i.user, &i.raw); e != nil {
			break
		}
		items = append(items, i)
	}
	if e == nil {
		e = rows.Err()
	}
	rows.Close()
	if e != nil {
		return e
	}
	for _, i := range items {
		var spec shardTableSpec
		if e = json.Unmarshal(i.raw, &spec); e != nil {
			return e
		}
		tx, err := beginShardTransaction(ctx, s.db)
		if err != nil {
			return err
		}
		var locked bool
		err = tx.QueryRow(ctx, "SELECT pg_try_advisory_xact_lock(hashtextextended($1,0))", "table-unique:"+i.id).Scan(&locked)
		if err == nil && locked {
			err = s.shardRuntime(i.cid, i.user).reserveTableUniques(ctx, tx, i.id, "", nil, false, spec)
		}
		if err == nil && locked {
			err = tx.Commit(ctx)
		} else {
			_ = tx.Rollback(ctx)
		}
		if err != nil {
			return err
		}
	}
	return nil
}
func (s *server) runTableUniqueResidencyWorker(ctx context.Context) {
	timer := time.NewTicker(10 * time.Second)
	defer timer.Stop()
	for {
		step, done := context.WithTimeout(ctx, 20*time.Second)
		_ = s.migrateTableUniqueResidency(step)
		done()
		select {
		case <-ctx.Done():
			return
		case <-timer.C:
		}
	}
}
