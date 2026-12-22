package main

// Table sharding uses typed PostgreSQL tables. Immutable typed history makes
// cross-database commit-response loss recoverable; the public table contains
// the latest published row. No relational row is written to records.payload.
import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

type tableImportOperation struct{}

type tableColumn struct {
	Name    string `json:"name"`
	Type    string `json:"type"`
	NotNull bool   `json:"notNull"`
}
type shardTableSpec struct {
	Uniques  []tableUnique `json:"uniques,omitempty"`
	ShardKey string        `json:"shardKey"`
	Schema   string        `json:"schema"`
	Table    string        `json:"table"`
	Key      string        `json:"key"`
	SourceID string        `json:"sourceId"`
	OID      uint32        `json:"oid"`
	Columns  []tableColumn `json:"columns"`
}

func (t shardTableSpec) public() string { return pgx.Identifier{t.Schema, t.Table}.Sanitize() }
func tablePrivate(collection, prefix string) string {
	return prefix + strings.ReplaceAll(collection, "-", "")
}
func tableQualified(collection, prefix string) string {
	return pgx.Identifier{"pollybase_tables", tablePrivate(collection, prefix)}.Sanitize()
}
func (t shardTableSpec) names() string {
	a := []string{}
	for _, c := range t.Columns {
		a = append(a, pgx.Identifier{c.Name}.Sanitize())
	}
	return strings.Join(a, ",")
}
func (t shardTableSpec) definitions(nullable bool) string {
	a := []string{}
	for _, c := range t.Columns {
		d := pgx.Identifier{c.Name}.Sanitize() + " " + c.Type
		if c.NotNull && !nullable {
			d += " NOT NULL"
		}
		a = append(a, d)
	}
	return strings.Join(a, ",")
}
func (rt *shardRuntime) tableSpec(ctx context.Context, collection string) (*shardTableSpec, error) {
	var raw []byte
	if e := rt.db.QueryRow(ctx, "SELECT table_spec FROM pollybase_shard_collections WHERE id=$1", collection).Scan(&raw); e != nil {
		return nil, e
	}
	if len(raw) == 0 || string(raw) == "null" {
		return nil, nil
	}
	var spec shardTableSpec
	e := json.Unmarshal(raw, &spec)
	return &spec, e
}

func inspectShardTable(ctx context.Context, conn interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, source shardImportSpec, field string) (shardTableSpec, error) {
	spec := shardTableSpec{ShardKey: field, Schema: source.Schema, Table: source.Table, Key: source.Key, SourceID: source.SourceID, OID: source.OID}
	var raw []byte
	var safe bool
	// The automatic subset deliberately rejects protections that cannot be
	// reproduced across independent databases. Defaults/sequences are not copied:
	// the gateway accepts complete typed rows with caller-supplied primary keys.
	e := conn.QueryRow(ctx, `SELECT c.relkind='r' AND NOT c.relispartition AND NOT c.relrowsecurity AND NOT c.relforcerowsecurity AND pg_has_role(c.relowner,'USAGE')
 AND NOT EXISTS(SELECT 1 FROM pg_inherits WHERE inhrelid=c.oid OR inhparent=c.oid)
 AND EXISTS(SELECT 1 FROM pg_index i JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=i.indkey[0] WHERE i.indrelid=c.oid AND i.indisprimary AND i.indisvalid AND i.indnkeyatts=1 AND a.attname=$2)
 AND NOT EXISTS(SELECT 1 FROM pg_constraint WHERE (conrelid=c.oid OR confrelid=c.oid) AND contype IN ('f','c','x'))
 AND NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=c.oid AND NOT tgisinternal)
 AND NOT EXISTS(SELECT 1 FROM pg_depend d JOIN pg_rewrite r ON r.oid=d.objid WHERE d.refobjid=c.oid AND r.ev_class<>c.oid)
 AND NOT EXISTS(SELECT 1 FROM pg_attribute a JOIN pg_type t ON t.oid=a.atttypid WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped AND (a.attgenerated<>'' OR a.attcollation NOT IN (0,'default'::regcollation) OR t.typnamespace<>'pg_catalog'::regnamespace OR t.typname NOT IN ('bool','int2','int4','int8','float4','float8','numeric','text','varchar','bpchar','uuid','date','timestamp','timestamptz','json','jsonb') OR left(a.attname,4)='_pb_')),
 (SELECT jsonb_agg(jsonb_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod),'notNull',a.attnotnull) ORDER BY a.attnum) FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped)
 FROM pg_class c WHERE c.oid=$1`, spec.OID, spec.Key).Scan(&safe, &raw)
	if e != nil || !safe {
		return spec, errors.New("table sharding requires an owned standalone table without RLS, foreign keys, custom triggers, views, generated columns, checks; supported built-in column types only")
	}
	spec.Uniques, e = inspectTableUniques(ctx, conn, spec.OID)
	if e != nil {
		return spec, e
	}
	if json.Unmarshal(raw, &spec.Columns) != nil || len(spec.Columns) == 0 || len(spec.Columns) > 64 {
		return spec, errors.New("table has unsupported columns")
	}
	found := false
	for _, c := range spec.Columns {
		if c.Name == field && c.NotNull && c.Type != "boolean" && c.Type != "json" && c.Type != "jsonb" {
			found = true
		}
	}
	if !found {
		return spec, errors.New("the policy shard key must name a NOT NULL column in the selected table")
	}
	return spec, nil
}

const tableRemoteSchema = `CREATE SCHEMA IF NOT EXISTS pollybase_tables;
CREATE TABLE IF NOT EXISTS pollybase_tables.registry(collection_id uuid PRIMARY KEY,schema_name text NOT NULL,table_name text NOT NULL,state text NOT NULL DEFAULT 'staging',UNIQUE(schema_name,table_name));
CREATE TABLE IF NOT EXISTS pollybase_tables.applied(collection_id uuid NOT NULL,record_key text NOT NULL,revision bigint NOT NULL,bucket int NOT NULL,deleted boolean NOT NULL,PRIMARY KEY(collection_id,record_key));
CREATE OR REPLACE FUNCTION pollybase_tables.guard_write() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF current_setting('pollybase.table_writer',true) IS DISTINCT FROM TG_ARGV[0] THEN RAISE EXCEPTION 'Write through the Pollybase gateway' USING ERRCODE='55000'; END IF; RETURN NULL; END;$$;
CREATE OR REPLACE FUNCTION pollybase_tables.freeze_source() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Source frozen for table sharding; use Pollybase after activation' USING ERRCODE='55000'; END;$$;`

func (rt *shardRuntime) prepareTableMember(ctx context.Context, collection, node string, spec shardTableSpec, source bool) error {
	conn, e := rt.open(ctx, node)
	if e != nil {
		return e
	}
	defer closeShard(conn)
	tx, e := conn.BeginTx(ctx, pgx.TxOptions{})
	if e != nil {
		return e
	}
	defer tx.Rollback(ctx)
	if _, e = tx.Exec(ctx, "SET LOCAL lock_timeout='4s'; SET LOCAL statement_timeout='15s';"+tableRemoteSchema); e != nil {
		return e
	}
	if _, e = tx.Exec(ctx, "SELECT pg_advisory_xact_lock(hashtextextended($1,0))", "table-ddl:"+spec.Schema+":"+spec.Table); e != nil {
		return e
	}
	var registered string
	e = tx.QueryRow(ctx, "SELECT collection_id::text FROM pollybase_tables.registry WHERE schema_name=$1 AND table_name=$2", spec.Schema, spec.Table).Scan(&registered)
	if e == nil {
		if registered != collection {
			return errors.New("this table is already enrolled in another policy")
		}
		if source {
			var frozen bool
			var cols []byte
			if e = tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=$1 AND tgname='pollybase_table_source_fence' AND tgenabled='O'),(SELECT jsonb_agg(jsonb_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod),'notNull',a.attnotnull) ORDER BY a.attnum) FROM pg_attribute a WHERE a.attrelid=$1 AND a.attnum>0 AND NOT a.attisdropped)`, spec.OID).Scan(&frozen, &cols); e != nil {
				return e
			}
			var actual []tableColumn
			_ = json.Unmarshal(cols, &actual)
			expected, _ := json.Marshal(spec.Columns)
			actualJSON, _ := json.Marshal(actual)
			actualUniques, e := inspectTableUniques(ctx, tx, spec.OID)
			if e != nil {
				return e
			}
			if !frozen || string(expected) != string(actualJSON) || !sameTableUniqueDefinition(spec.Uniques, actualUniques) {
				return errors.New("the reviewed source schema or write fence changed; operator recovery is required")
			}
		}
		var state string
		if e = tx.QueryRow(ctx, "SELECT state FROM pollybase_tables.registry WHERE collection_id=$1", collection).Scan(&state); e != nil {
			return e
		}
		if state == "active" {
			var cols []byte
			var guarded bool
			if e = tx.QueryRow(ctx, `SELECT (SELECT jsonb_agg(jsonb_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod),'notNull',a.attnotnull) ORDER BY a.attnum) FROM pg_attribute a WHERE a.attrelid=to_regclass($1) AND a.attnum>0 AND NOT a.attisdropped),EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass($1) AND tgname='pollybase_table_gateway_only' AND tgenabled='O')`, spec.public()).Scan(&cols, &guarded); e != nil {
				return e
			}
			var actual []tableColumn
			if e = json.Unmarshal(cols, &actual); e != nil {
				return errors.New("published table is missing; operator recovery is required")
			}
			expected, _ := json.Marshal(spec.Columns)
			actualJSON, _ := json.Marshal(actual)
			if !guarded || string(expected) != string(actualJSON) {
				return errors.New("published table schema or write guard changed; operator recovery is required")
			}
		}
		return tx.Commit(ctx)
	}
	if !errors.Is(e, pgx.ErrNoRows) {
		return e
	}
	var exists bool
	if e = tx.QueryRow(ctx, "SELECT to_regclass($1) IS NOT NULL", spec.public()).Scan(&exists); e != nil {
		return e
	}
	if exists {
		if _, e = tx.Exec(ctx, "LOCK TABLE "+spec.public()+" IN ACCESS EXCLUSIVE MODE"); e != nil {
			return e
		}
		// Destinations must match exactly and be empty; never merge overlapping data.
		var cols []byte
		var oid uint32
		if e = tx.QueryRow(ctx, `SELECT c.oid,(SELECT jsonb_agg(jsonb_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod),'notNull',a.attnotnull) ORDER BY a.attnum) FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped) FROM pg_class c WHERE c.oid=$1::regclass`, spec.public()).Scan(&oid, &cols); e != nil {
			return e
		}
		var actual []tableColumn
		_ = json.Unmarshal(cols, &actual)
		expected, _ := json.Marshal(spec.Columns)
		actualJSON, _ := json.Marshal(actual)
		if string(expected) != string(actualJSON) {
			return errors.New("destination table schema differs from the source")
		}
		if source {
			if oid != spec.OID {
				return errors.New("source table identity changed")
			}
			checked, e := inspectShardTable(ctx, tx, shardImportSpec{Schema: spec.Schema, Table: spec.Table, Key: spec.Key, OID: spec.OID, SourceID: spec.SourceID}, spec.ShardKey)
			if e != nil {
				return e
			}
			if !sameTableUniqueDefinition(spec.Uniques, checked.Uniques) {
				return errors.New("source unique constraints changed during setup; reload the table")
			}

			for _, field := range []string{spec.Key, spec.ShardKey} {
				q := pgx.Identifier{field}.Sanitize()
				var invalid bool
				if e = tx.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM "+spec.public()+" t WHERE octet_length("+q+"::text) NOT BETWEEN 1 AND 256 OR position('/' in "+q+"::text)>0 OR position(chr(10) in "+q+"::text)>0 OR position(chr(13) in "+q+"::text)>0 OR octet_length(to_jsonb(t)::text)>262144 LIMIT 1)").Scan(&invalid); e != nil {
					return e
				}
				if invalid {
					return errors.New("source rows exceed supported key or row size limits; no source fence was installed")
				}
			}
		} else {
			var any bool
			if e = tx.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM "+spec.public()+" LIMIT 1)").Scan(&any); e != nil {
				return e
			}
			if any {
				return errors.New("destination table contains rows; reconcile it explicitly before sharding")
			}
			checked, e := inspectShardTable(ctx, tx, shardImportSpec{Schema: spec.Schema, Table: spec.Table, Key: spec.Key, OID: oid, SourceID: node}, spec.Key)
			if e != nil {
				return e
			}
			if !destinationUniqueCompatible(spec.Uniques, checked.Uniques) {
				return errors.New("destination unique constraints differ from the source; enrollment blocked")
			}
		}
	}
	if _, e = tx.Exec(ctx, "CREATE SCHEMA IF NOT EXISTS "+pgx.Identifier{spec.Schema}.Sanitize()); e != nil {
		return e
	}
	stage, history := tableQualified(collection, "t_"), tableQualified(collection, "h_")
	if _, e = tx.Exec(ctx, "CREATE TABLE "+stage+" ("+spec.definitions(false)+",PRIMARY KEY("+pgx.Identifier{spec.Key}.Sanitize()+")); CREATE TABLE "+history+" ("+spec.definitions(true)+",_pb_key text NOT NULL,_pb_revision bigint NOT NULL,_pb_bucket int NOT NULL,_pb_digest text NOT NULL,_pb_deleted bool NOT NULL,_pb_created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(_pb_key,_pb_revision));"); e != nil {
		return e
	}
	// A provider's default ACLs must not expose a newly materialized table to
	// anonymous/application roles. Original ACLs remain on the retained backup.
	for _, relation := range []string{stage, history} {
		var roles []string
		if e = tx.QueryRow(ctx, `SELECT coalesce(array_agg(DISTINCT CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee)::text END),'{}'::text[]) FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE c.oid=$1::regclass AND a.grantee<>c.relowner`, relation).Scan(&roles); e != nil {
			return e
		}
		for _, role := range roles {
			q := pgx.Identifier{role}.Sanitize()
			if role == "PUBLIC" {
				q = "PUBLIC"
			}
			if _, e = tx.Exec(ctx, "REVOKE ALL ON TABLE "+relation+" FROM "+q); e != nil {
				return e
			}
		}
	}
	if _, e = tx.Exec(ctx, "INSERT INTO pollybase_tables.registry(collection_id,schema_name,table_name) VALUES($1,$2,$3)", collection, spec.Schema, spec.Table); e != nil {
		return e
	}
	if exists {
		if _, e = tx.Exec(ctx, "CREATE TRIGGER pollybase_table_source_fence BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE ON "+spec.public()+" FOR EACH STATEMENT EXECUTE FUNCTION pollybase_tables.freeze_source()"); e != nil {
			return e
		}
	}
	return tx.Commit(ctx)
}

func (rt *shardRuntime) stageTableVersion(ctx context.Context, conn shardConnection, collection, key string, bucket int, record shardRecord, spec shardTableSpec) error {
	hist := tableQualified(collection, "h_")
	cols := spec.names()
	selects := []string{}
	for _, c := range spec.Columns {
		selects = append(selects, "r."+pgx.Identifier{c.Name}.Sanitize())
	}
	payload := record.payload
	if record.deleted {
		payload = []byte("{}")
	}
	tag, e := conn.Exec(ctx, "INSERT INTO "+hist+" ("+cols+",_pb_key,_pb_revision,_pb_bucket,_pb_digest,_pb_deleted) SELECT "+strings.Join(selects, ",")+",$2,$3,$4,$5,$6 FROM jsonb_populate_record(NULL::"+hist+",$1::jsonb) r ON CONFLICT(_pb_key,_pb_revision) DO UPDATE SET _pb_revision=excluded._pb_revision WHERE "+pgx.Identifier{tablePrivate(collection, "h_")}.Sanitize()+"._pb_digest=excluded._pb_digest AND "+pgx.Identifier{tablePrivate(collection, "h_")}.Sanitize()+"._pb_deleted=excluded._pb_deleted", string(payload), key, record.revision, bucket, record.digest, record.deleted)
	if e == nil && tag.RowsAffected() != 1 {
		return errors.New("immutable typed version conflict")
	}
	return e
}
func (rt *shardRuntime) readTableVersion(ctx context.Context, conn shardConnection, collection, key string, revision int64, spec shardTableSpec) (shardRecord, error) {
	record := shardRecord{revision: revision}
	cols := []string{}
	for _, c := range spec.Columns {
		cols = append(cols, "h."+pgx.Identifier{c.Name}.Sanitize())
	}
	var raw []byte
	e := conn.QueryRow(ctx, "SELECT (SELECT row_to_json(x) FROM (SELECT "+strings.Join(cols, ",")+") x),_pb_digest,_pb_deleted FROM "+tableQualified(collection, "h_")+" h WHERE _pb_key=$1 AND _pb_revision=$2", key, revision).Scan(&raw, &record.digest, &record.deleted)
	if e == nil {
		record.payload, e = canonicalShardDocument(raw)
	}
	return record, e
}

// Publication repair is serialized with ordinary writes and bucket cutover.
// A failed remote publication remains dirty and is retried by the persistent
// maintenance worker; clients get an uncertain/retry response, never success.
func (rt *shardRuntime) publishTableRow(ctx context.Context, collection, key string) error {
	spec, e := rt.tableSpec(ctx, collection)
	if e != nil || spec == nil {
		return e
	}
	tx, e := beginShardTransaction(ctx, rt.db)
	if e != nil {
		return e
	}
	defer tx.Rollback(ctx)
	var ignored string
	if e = tx.QueryRow(ctx, "SELECT seed FROM pollybase_shard_collections WHERE id=$1 FOR SHARE", collection).Scan(&ignored); e != nil {
		return e
	}
	var bucket int
	if e = tx.QueryRow(ctx, "SELECT bucket FROM pollybase_shard_heads WHERE collection_id=$1 AND record_key=$2", collection, key).Scan(&bucket); e != nil {
		return e
	}
	var owners, targets []string
	if e = tx.QueryRow(ctx, "SELECT owners,targets FROM pollybase_shard_buckets WHERE collection_id=$1 AND bucket=$2 FOR SHARE", collection, bucket).Scan(&owners, &targets); e != nil {
		return e
	}
	var revision int64
	var deleted, dirty bool
	if e = tx.QueryRow(ctx, "SELECT revision,deleted,table_dirty FROM pollybase_shard_heads WHERE collection_id=$1 AND record_key=$2 FOR UPDATE", collection, key).Scan(&revision, &deleted, &dirty); e != nil {
		return e
	}
	if dirty {
		ctx = context.WithValue(ctx, tableImportOperation{}, true)
	}
	for _, node := range uniqueNodes(append(owners, targets...)) {
		if e = rt.publishTableCopy(ctx, collection, node, key, revision, deleted, *spec); e != nil {
			return e
		}
	}
	_, e = tx.Exec(ctx, "UPDATE pollybase_shard_heads SET table_dirty=false WHERE collection_id=$1 AND record_key=$2", collection, key)
	if e != nil {
		return e
	}
	return tx.Commit(ctx)
}
func (rt *shardRuntime) publishTableCopy(ctx context.Context, collection, node, key string, revision int64, deleted bool, spec shardTableSpec) error {
	conn, e := rt.open(ctx, node)
	if e != nil {
		return e
	}
	defer closeShard(conn)
	tx, e := conn.BeginTx(ctx, pgx.TxOptions{})
	if e != nil {
		return e
	}
	defer tx.Rollback(ctx)
	if _, e = tx.Exec(ctx, "SET LOCAL lock_timeout='4s'; SET LOCAL statement_timeout='10s'; SELECT set_config('pollybase.table_writer',$1,true)", collection); e != nil {
		return e
	}
	var state string
	if e = tx.QueryRow(ctx, "SELECT state FROM pollybase_tables.registry WHERE collection_id=$1 FOR SHARE", collection).Scan(&state); e != nil {
		return e
	}
	target := tableQualified(collection, "t_")
	if state == "active" {
		target = spec.public()
	}
	if _, e = tx.Exec(ctx, "INSERT INTO pollybase_tables.applied(collection_id,record_key,revision,bucket,deleted) VALUES($1,$2,0,0,false) ON CONFLICT DO NOTHING", collection, key); e != nil {
		return e
	}
	var applied int64
	if e = tx.QueryRow(ctx, "SELECT revision FROM pollybase_tables.applied WHERE collection_id=$1 AND record_key=$2 FOR UPDATE", collection, key).Scan(&applied); e != nil {
		return e
	}
	if applied > revision || applied == revision && ctx.Value(tableImportOperation{}) != true {
		return tx.Commit(ctx)
	}
	var bucket int
	var actualDeleted bool
	if e = tx.QueryRow(ctx, "SELECT _pb_bucket,_pb_deleted FROM "+tableQualified(collection, "h_")+" WHERE _pb_key=$1 AND _pb_revision=$2", key, revision).Scan(&bucket, &actualDeleted); e != nil {
		return e
	}
	if actualDeleted != deleted {
		return errors.New("typed version state mismatch")
	}
	if deleted {
		_, e = tx.Exec(ctx, "DELETE FROM "+target+" WHERE "+pgx.Identifier{spec.Key}.Sanitize()+"::text=$1", key)
	} else {
		updates := []string{}
		for _, c := range spec.Columns {
			q := pgx.Identifier{c.Name}.Sanitize()
			updates = append(updates, q+"=excluded."+q)
		}
		_, e = tx.Exec(ctx, "INSERT INTO "+target+" ("+spec.names()+") SELECT "+spec.names()+" FROM "+tableQualified(collection, "h_")+" WHERE _pb_key=$1 AND _pb_revision=$2 ON CONFLICT ("+pgx.Identifier{spec.Key}.Sanitize()+") DO UPDATE SET "+strings.Join(updates, ","), key, revision)
	}
	if e != nil {
		return e
	}
	if _, e = tx.Exec(ctx, "UPDATE pollybase_tables.applied SET revision=$3,bucket=$4,deleted=$5 WHERE collection_id=$1 AND record_key=$2", collection, key, revision, bucket, deleted); e != nil {
		return e
	}
	return tx.Commit(ctx)
}

func (rt *shardRuntime) normalizeTableRow(ctx context.Context, collection, key, partition string, payload []byte) ([]byte, error) {
	spec, e := rt.tableSpec(ctx, collection)
	if e != nil || spec == nil {
		return payload, e
	}
	var value map[string]json.RawMessage
	if json.Unmarshal(payload, &value) != nil || len(value) != len(spec.Columns) {
		return nil, errors.New("table writes must include exactly the table columns")
	}
	for _, c := range spec.Columns {
		v, ok := value[c.Name]
		if !ok || c.NotNull && string(v) == "null" {
			return nil, errors.New("table writes require every column and non-null required values")
		}
	}
	var node string
	if e = rt.db.QueryRow(ctx, "SELECT connection_id::text FROM pollybase_shard_members WHERE collection_id=$1 ORDER BY connection_id LIMIT 1", collection).Scan(&node); e != nil {
		return nil, e
	}
	conn, e := rt.open(ctx, node)
	if e != nil {
		return nil, e
	}
	defer closeShard(conn)
	cols := []string{}
	for _, c := range spec.Columns {
		cols = append(cols, "r."+pgx.Identifier{c.Name}.Sanitize())
	}
	var raw []byte
	if e = conn.QueryRow(ctx, "SELECT row_to_json(x) FROM (SELECT "+strings.Join(cols, ",")+" FROM jsonb_populate_record(NULL::"+tableQualified(collection, "h_")+",$1::jsonb) r) x", string(payload)).Scan(&raw); e != nil {
		return nil, errors.New("row values do not match the PostgreSQL column types")
	}
	raw, e = canonicalShardDocument(raw)
	if e != nil {
		return nil, e
	}
	pk, e := scalarImportKey(raw, spec.Key, "")
	if e != nil || pk != key {
		return nil, errors.New("the primary key column must match the record URL")
	}
	var field string
	if e = rt.db.QueryRow(ctx, "SELECT shard_key FROM pollybase_shard_collections WHERE id=$1", collection).Scan(&field); e != nil {
		return nil, e
	}
	actual, e := scalarImportKey(raw, field, "")
	if e != nil || actual != partition {
		return nil, errors.New("partition key must match the canonical shard column value")
	}
	return raw, nil
}

func (rt *shardRuntime) activateTableMember(ctx context.Context, collection, node string, spec shardTableSpec) error {
	conn, e := rt.open(ctx, node)
	if e != nil {
		return e
	}
	defer closeShard(conn)
	tx, e := conn.BeginTx(ctx, pgx.TxOptions{})
	if e != nil {
		return e
	}
	defer tx.Rollback(ctx)
	if _, e = tx.Exec(ctx, "SET LOCAL lock_timeout='4s'; SET LOCAL statement_timeout='15s'"); e != nil {
		return e
	}
	var state string
	if e = tx.QueryRow(ctx, "SELECT state FROM pollybase_tables.registry WHERE collection_id=$1 FOR UPDATE", collection).Scan(&state); e != nil {
		return e
	}
	if state == "active" {
		return tx.Commit(ctx)
	}
	var exists bool
	if e = tx.QueryRow(ctx, "SELECT to_regclass($1) IS NOT NULL", spec.public()).Scan(&exists); e != nil {
		return e
	}
	if exists {
		// Retain the original relation, its constraints and privileges as a frozen
		// backup; never DROP/TRUNCATE the source or an existing destination.
		if _, e = tx.Exec(ctx, "LOCK TABLE "+spec.public()+" IN ACCESS EXCLUSIVE MODE"); e != nil {
			return e
		}
		if node != spec.SourceID {
			var any bool
			if e = tx.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM "+spec.public()+" LIMIT 1)").Scan(&any); e != nil {
				return e
			}
			if any {
				return errors.New("destination changed during migration; activation blocked")
			}
		}
		backup := pgx.Identifier{tablePrivate(collection, "original_")}.Sanitize()
		if _, e = tx.Exec(ctx, "ALTER TABLE "+spec.public()+" RENAME TO "+backup+"; ALTER TABLE "+pgx.Identifier{spec.Schema, tablePrivate(collection, "original_")}.Sanitize()+" SET SCHEMA pollybase_tables"); e != nil {
			return e
		}
	}
	stage := tableQualified(collection, "t_")
	if _, e = tx.Exec(ctx, "ALTER TABLE "+stage+" SET SCHEMA "+pgx.Identifier{spec.Schema}.Sanitize()+"; ALTER TABLE "+pgx.Identifier{spec.Schema, tablePrivate(collection, "t_")}.Sanitize()+" RENAME TO "+pgx.Identifier{spec.Table}.Sanitize()); e != nil {
		return e
	}
	if _, e = tx.Exec(ctx, "CREATE TRIGGER pollybase_table_gateway_only BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE ON "+spec.public()+" FOR EACH STATEMENT EXECUTE FUNCTION pollybase_tables.guard_write('"+collection+"')"); e != nil {
		return e
	}
	if _, e = tx.Exec(ctx, "SELECT pg_notify('pgrst','reload schema')"); e != nil {
		return e
	}
	if _, e = tx.Exec(ctx, "UPDATE pollybase_tables.registry SET state='active' WHERE collection_id=$1", collection); e != nil {
		return e
	}
	return tx.Commit(ctx)
}

func (s *server) executeTableImport(ctx context.Context, cid, user, collection, job, token string, spec shardTableSpec) error {
	ctx = context.WithValue(ctx, tableImportOperation{}, true)
	rt := s.shardRuntime(cid, user)
	var nodes []string
	if e := s.db.QueryRow(ctx, "SELECT array_agg(connection_id::text ORDER BY connection_id) FROM pollybase_shard_members WHERE collection_id=$1", collection).Scan(&nodes); e != nil {
		return e
	}
	if e := s.tableImportPhase(ctx, job, token, "preparing", "Preparing and validating destination tables."); e != nil {
		return e
	}
	// Validate every destination before freezing the source.
	for _, node := range nodes {
		if node != spec.SourceID {
			if e := rt.prepareTableMember(ctx, collection, node, spec, false); e != nil {
				return e
			}
		}
	}
	if e := s.tableImportPhase(ctx, job, token, "freezing", "Securing the original source against writes."); e != nil {
		return e
	}
	if e := rt.prepareTableMember(ctx, collection, spec.SourceID, spec, true); e != nil {
		return e
	}
	source, e := rt.open(ctx, spec.SourceID)
	if e != nil {
		return e
	}
	defer closeShard(source)
	// Resolve by reviewed OID: a retry after partial activation reads the retained
	// original relation, never the newly sharded table with the same public name.
	var sourceSchema, sourceName string
	if e = source.QueryRow(ctx, "SELECT n.nspname,c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.oid=$1", spec.OID).Scan(&sourceSchema, &sourceName); e != nil {
		return e
	}
	original := pgx.Identifier{sourceSchema, sourceName}.Sanitize()
	var field string
	if e = s.db.QueryRow(ctx, "SELECT shard_key FROM pollybase_shard_collections WHERE id=$1", collection).Scan(&field); e != nil {
		return e
	}
	var total int64
	if e = source.QueryRow(ctx, "SELECT count(*) FROM "+original).Scan(&total); e != nil {
		return e
	}
	tag, e := s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET total_rows=$3,copy_started_at=now(),copy_start_rows=(SELECT count(*) FROM pollybase_shard_heads WHERE collection_id=$4 AND revision>0 AND NOT deleted),phase='copying',message='Copying and verifying typed rows.',updated_at=now() WHERE id=$1 AND lease_token=$2 AND state='running' AND lease_until>now()", job, token, total, collection)
	if e != nil {
		return e
	}
	if tag.RowsAffected() != 1 {
		return errors.New("table migration lease lost")
	}
	// Publish fenced, access-restricted tables before copying. Their contents are
	// a migration preview, never an application-ready collection.
	for _, node := range nodes {
		if e = rt.activateTableMember(ctx, collection, node, spec); e != nil {
			return e
		}
	}
	// Activation moves the source into its retained backup schema. Resolve its
	// identity again so a fresh run never copies the now-empty public preview.
	if e = source.QueryRow(ctx, "SELECT n.nspname,c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.oid=$1", spec.OID).Scan(&sourceSchema, &sourceName); e != nil {
		return e
	}
	original = pgx.Identifier{sourceSchema, sourceName}.Sanitize()
	var cursor string
	var count int64
	if e = s.db.QueryRow(ctx, "SELECT table_cursor,imported FROM pollybase_shard_imports WHERE id=$1", job).Scan(&cursor, &count); e != nil {
		return e
	}
	// Older jobs have no cursor; replay their receipts safely from the start.
	if cursor == "" {
		count = 0
	}
	for {
		rows, e := source.Query(ctx, "SELECT to_jsonb(t) FROM "+original+" t WHERE "+pgx.Identifier{spec.Key}.Sanitize()+"::text COLLATE \"C\">$1 ORDER BY "+pgx.Identifier{spec.Key}.Sanitize()+"::text COLLATE \"C\" LIMIT 32", cursor)
		if e != nil {
			return e
		}
		batch := [][]byte{}
		for rows.Next() {
			var raw []byte
			if e = rows.Scan(&raw); e != nil {
				break
			}
			batch = append(batch, raw)
		}
		if e == nil {
			e = rows.Err()
		}
		rows.Close()
		if e != nil {
			return e
		}
		if len(batch) == 0 {
			break
		}
		for _, raw := range batch {
			if len(raw) > 256*1024 {
				return errors.New("source row exceeds the gateway row size limit")
			}
			canonical, e := canonicalShardDocument(raw)
			if e != nil {
				return e
			}
			key, e := scalarImportKey(canonical, spec.Key, "")
			if e != nil {
				return e
			}
			partition, e := scalarImportKey(canonical, field, "")
			if e != nil {
				return e
			}
			if _, _, e = rt.commitWrite(ctx, collection, key, partition, "table-import:"+shardDigest([]byte(key)), "0", canonical, false); e != nil {
				return e
			}
			if _, _, e = rt.get(ctx, collection, key); e != nil {
				return e
			}
			cursor = key
			count++
		}
		tag, e := s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET imported=$3,table_cursor=$4,message='Source frozen. Copying and verifying real typed table rows.',updated_at=now() WHERE id=$1 AND lease_token=$2 AND state='running' AND lease_until>now()", job, token, count, cursor)
		if e != nil {
			return e
		}
		if tag.RowsAffected() != 1 {
			return errors.New("table migration lease lost")
		}
	}
	if e = s.tableImportPhase(ctx, job, token, "verifying", "Verifying copied rows before activation."); e != nil {
		return e
	}
	// Re-read the frozen original, including the checkpoint prefix, to verify
	// committed versions and repair partially published/missing public rows.
	// Copying resumes at the checkpoint; verification always covers the full table.
	verified := int64(0)
	verifyCursor := ""
	for {
		rows, err := source.Query(ctx, "SELECT to_jsonb(t) FROM "+original+" t WHERE "+pgx.Identifier{spec.Key}.Sanitize()+"::text COLLATE \"C\">$1 ORDER BY "+pgx.Identifier{spec.Key}.Sanitize()+"::text COLLATE \"C\" LIMIT 32", verifyCursor)
		if err != nil {
			return err
		}
		batch := [][]byte{}
		for rows.Next() {
			var raw []byte
			if err = rows.Scan(&raw); err != nil {
				break
			}
			batch = append(batch, raw)
		}
		if err == nil {
			err = rows.Err()
		}
		rows.Close()
		if err != nil {
			return err
		}
		if len(batch) == 0 {
			break
		}
		for _, raw := range batch {
			canonical, err := canonicalShardDocument(raw)
			if err != nil {
				return err
			}
			key, err := scalarImportKey(canonical, spec.Key, "")
			if err != nil {
				return err
			}
			partition, err := scalarImportKey(canonical, field, "")
			if err != nil {
				return err
			}
			normalized, err := rt.normalizeTableRow(ctx, collection, key, partition, canonical)
			if err != nil {
				return err
			}
			record, _, err := rt.get(ctx, collection, key)
			if err != nil {
				return err
			}
			if record.digest != shardDigest(normalized) {
				return errors.New("copied table row differs from the frozen original; recovery required")
			}
			if err = rt.publishTableRow(ctx, collection, key); err != nil {
				return err
			}
			verifyCursor = key
			verified++
		}
	}
	if verified != total || count != total {
		return errors.New("migration checkpoint or source row count changed; activation blocked")
	}
	// Every row has a verified immutable typed version and published public row.
	var copied int64
	if e = s.db.QueryRow(ctx, "SELECT count(*) FROM pollybase_shard_heads WHERE collection_id=$1 AND revision>0 AND NOT deleted", collection).Scan(&copied); e != nil {
		return e
	}
	if copied != count {
		return errors.New("source row count changed across migration attempts; activation blocked")
	}
	if e = s.tableImportPhase(ctx, job, token, "activating", "Publishing verified tables on every shard."); e != nil {
		return e
	}
	for _, node := range nodes {
		if e = rt.activateTableMember(ctx, collection, node, spec); e != nil {
			return e
		}
	}
	tag, e = s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET state='succeeded',phase='managed',message='Real table sharding active. Original source retained as a frozen backup. Route all writes through Pollybase.',imported=$3,lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=$1 AND lease_token=$2 AND state='running' AND lease_until>now()", job, token, count)
	if e != nil {
		return e
	}
	if tag.RowsAffected() != 1 {
		return fmt.Errorf("table activation lease lost")
	}
	return nil
}

// Repair acknowledged-control-plane/uncertain-member publication after restart.
func (s *server) repairTablePublication(ctx context.Context) {
	rows, e := s.db.Query(ctx, "SELECT h.collection_id,h.record_key,c.cluster_id,k.user_id FROM pollybase_shard_heads h JOIN pollybase_shard_collections c ON c.id=h.collection_id JOIN pollybase_clusters k ON k.id=c.cluster_id WHERE h.table_dirty AND c.table_spec IS NOT NULL AND "+activeShardPolicySQL+" LIMIT 16")
	if e != nil {
		return
	}
	type item struct{ collection, key, cluster, user string }
	batch := []item{}
	for rows.Next() {
		var i item
		if rows.Scan(&i.collection, &i.key, &i.cluster, &i.user) == nil {
			batch = append(batch, i)
		}
	}
	rows.Close()
	for _, i := range batch {
		op, stop := context.WithTimeout(ctx, 8*time.Second)
		guard, release, e := shardActivity(op, s.db, i.collection)
		if e == nil {
			_ = s.shardRuntime(i.cluster, i.user).publishTableRow(guard, i.collection, i.key)
			release()
		}
		stop()
	}
}

func defaultTableJSON(raw []byte) []byte {
	if len(raw) == 0 {
		return []byte("null")
	}
	return raw
}

func (rt *shardRuntime) cleanTableBucket(ctx context.Context, conn shardConnection, collection string, bucket int, spec shardTableSpec) error {
	return rt.cleanTableBucketStorage(ctx, conn, collection, bucket, spec, false)
}

// Public rows can be removed after owner cutover; immutable history remains
// readable for in-flight requests until the existing retirement grace expires.
func (rt *shardRuntime) cleanTableBucketStorage(ctx context.Context, conn shardConnection, collection string, bucket int, spec shardTableSpec, retainHistory bool) error {
	tx, e := conn.BeginTx(ctx, pgx.TxOptions{})
	if e != nil {
		return e
	}
	defer tx.Rollback(ctx)
	if _, e = tx.Exec(ctx, "SET LOCAL lock_timeout='4s';SET LOCAL statement_timeout='15s'"); e != nil {
		return e
	}
	var schema, name, state string
	if e = tx.QueryRow(ctx, "SELECT schema_name,table_name,state FROM pollybase_tables.registry WHERE collection_id=$1 FOR SHARE", collection).Scan(&schema, &name, &state); e != nil {
		return e
	}
	if schema != spec.Schema || name != spec.Table || state != "active" {
		return errors.New("retired table identity changed; cleanup blocked")
	}
	if _, e = tx.Exec(ctx, "SELECT set_config('pollybase.table_writer',$1,true)", collection); e != nil {
		return e
	}
	if _, e = tx.Exec(ctx, "DELETE FROM "+spec.public()+" t USING pollybase_tables.applied a WHERE a.collection_id=$1 AND a.bucket=$2 AND t."+pgx.Identifier{spec.Key}.Sanitize()+"::text=a.record_key", collection, bucket); e != nil {
		return e
	}
	if _, e = tx.Exec(ctx, "DELETE FROM pollybase_tables.applied WHERE collection_id=$1 AND bucket=$2", collection, bucket); e != nil {
		return e
	}
	if !retainHistory {
		if _, e = tx.Exec(ctx, "DELETE FROM "+tableQualified(collection, "h_")+" WHERE _pb_bucket=$1", bucket); e != nil {
			return e
		}
	}
	return tx.Commit(ctx)
}

var errPublishedTableMissing = errors.New("published table is missing")

func (rt *shardRuntime) inspectTableStorage(ctx context.Context, conn shardConnection, collection string, spec shardTableSpec) ([]byte, error) {
	var state string
	if e := conn.QueryRow(ctx, "SELECT state FROM pollybase_tables.registry WHERE collection_id=$1", collection).Scan(&state); e != nil {
		return nil, e
	}
	target := tableQualified(collection, "t_")
	if state == "active" {
		target = spec.public()
	}
	var exists bool
	if e := conn.QueryRow(ctx, "SELECT to_regclass($1) IS NOT NULL", target).Scan(&exists); e != nil {
		return nil, e
	}
	if !exists && state == "active" {
		return nil, errPublishedTableMissing
	}
	var raw []byte
	e := conn.QueryRow(ctx, `SELECT jsonb_build_object('database',current_database(),'publicReady',$2::boolean,'physicalTable',$3::text,'records',(SELECT count(*) FROM `+target+`),'versions',(SELECT count(*) FROM `+tableQualified(collection, "h_")+`),'samples',coalesce((SELECT jsonb_agg(x) FROM (SELECT a.record_key AS key,a.revision::text AS version,a.bucket,to_jsonb(t) AS document FROM `+target+` t JOIN pollybase_tables.applied a ON a.collection_id=$1 AND a.record_key=t.`+pgx.Identifier{spec.Key}.Sanitize()+`::text WHERE NOT a.deleted ORDER BY a.record_key LIMIT 5)x),'[]'::jsonb))`, collection, state == "active", target).Scan(&raw)
	return raw, e
}
