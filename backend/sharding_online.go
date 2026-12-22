package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// Source mutations and their journal entries commit together. The routing row's
// SHARE lock is held through each source transaction; fencing waits for them.
const onlineSourceDDL = `
CREATE SCHEMA IF NOT EXISTS pollybase_shards;
CREATE TABLE IF NOT EXISTS pollybase_shards.online_sources(collection_id uuid PRIMARY KEY,source_oid oid NOT NULL UNIQUE,key_column text NOT NULL,shard_column text NOT NULL,columns_json jsonb NOT NULL,phase text NOT NULL CHECK(phase IN ('source','fenced')));
CREATE TABLE IF NOT EXISTS pollybase_shards.online_events(event_id bigserial PRIMARY KEY,collection_id uuid NOT NULL,record_key text NOT NULL,partition_key text NOT NULL,payload jsonb NOT NULL,deleted boolean NOT NULL,applied boolean NOT NULL DEFAULT false);
CREATE INDEX IF NOT EXISTS online_events_pending ON pollybase_shards.online_events(collection_id,event_id) WHERE NOT applied;
CREATE TABLE IF NOT EXISTS pollybase_shards.online_versions(collection_id uuid NOT NULL,record_key text NOT NULL,partition_key text NOT NULL,revision bigint NOT NULL,PRIMARY KEY(collection_id,record_key));
CREATE TABLE IF NOT EXISTS pollybase_shards.online_requests(collection_id uuid NOT NULL,request_id text NOT NULL,fingerprint text NOT NULL,response jsonb NOT NULL,copied boolean NOT NULL DEFAULT false,PRIMARY KEY(collection_id,request_id));
REVOKE ALL ON pollybase_shards.online_sources,pollybase_shards.online_events,pollybase_shards.online_versions,pollybase_shards.online_requests FROM PUBLIC;
CREATE OR REPLACE FUNCTION pollybase_shards.capture_online_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $body$
DECLARE config pollybase_shards.online_sources%ROWTYPE; doc jsonb; olddoc jsonb; k text; part text; rev bigint; previous text;
BEGIN
 SELECT * INTO STRICT config FROM pollybase_shards.online_sources WHERE collection_id=TG_ARGV[0]::uuid FOR SHARE;
 IF TG_RELID<>config.source_oid OR config.phase<>'source' THEN RAISE EXCEPTION 'Pollybase source is fenced; use the Pollybase API' USING ERRCODE='55000'; END IF;
 IF TG_OP='TRUNCATE' THEN RAISE EXCEPTION 'TRUNCATE is disabled during an online migration' USING ERRCODE='55000'; END IF;
 IF TG_OP='DELETE' THEN doc=to_jsonb(OLD); ELSE doc=to_jsonb(NEW); END IF;
 IF TG_OP='UPDATE' THEN
  olddoc=to_jsonb(OLD);
  IF olddoc->config.key_column IS DISTINCT FROM doc->config.key_column OR olddoc->config.shard_column IS DISTINCT FROM doc->config.shard_column THEN RAISE EXCEPTION 'Online migration primary and shard keys are immutable' USING ERRCODE='22023'; END IF;
 END IF;
 k=doc->>config.key_column; part=doc->>config.shard_column;
 IF k IS NULL OR k='' OR octet_length(k)>256 OR k ~ E'[\\r\\n/]' OR part IS NULL OR part='' OR octet_length(part)>256 OR part ~ E'[\\r\\n/]' OR octet_length(doc::text)>262144 THEN RAISE EXCEPTION 'Row is outside the online document API limits' USING ERRCODE='22023'; END IF;
 SELECT partition_key INTO previous FROM pollybase_shards.online_versions WHERE collection_id=config.collection_id AND record_key=k FOR UPDATE;
 IF FOUND AND previous<>part THEN RAISE EXCEPTION 'Partition keys are immutable, including after deletion' USING ERRCODE='22023'; END IF;
 INSERT INTO pollybase_shards.online_events(collection_id,record_key,partition_key,payload,deleted) VALUES(config.collection_id,k,part,doc,TG_OP='DELETE') RETURNING event_id INTO rev;
 INSERT INTO pollybase_shards.online_versions VALUES(config.collection_id,k,part,rev) ON CONFLICT(collection_id,record_key) DO UPDATE SET revision=excluded.revision;
 RETURN NULL;
END;$body$;`

func importMode(spec *shardImportSpec) string {
	if spec.Mode == "online" {
		return "online"
	}
	return "snapshot"
}
func sqlLiteral(value string) string { return "'" + strings.ReplaceAll(value, "'", "''") + "'" }
func rollbackOnline(tx pgx.Tx) {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	_ = tx.Rollback(ctx)
}

func onlineColumns(ctx context.Context, conn interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, spec shardImportSpec) ([]string, error) {
	var raw []byte
	var supported bool
	var oid uint32
	qualified := pgx.Identifier{spec.Schema, spec.Table}.Sanitize()
	err := conn.QueryRow(ctx, `SELECT c.oid,coalesce(jsonb_agg(a.attname ORDER BY a.attnum),'[]'),bool_and(a.attgenerated='' AND a.attidentity<>'a') AND pg_has_role(c.relowner,'USAGE') AND has_table_privilege(c.oid,'SELECT') AND has_table_privilege(c.oid,'INSERT') AND has_table_privilege(c.oid,'UPDATE') AND has_table_privilege(c.oid,'DELETE') AND NOT EXISTS(SELECT 1 FROM pg_inherits i WHERE i.inhparent=c.oid OR i.inhrelid=c.oid) AND NOT EXISTS(SELECT 1 FROM pg_rewrite r WHERE r.ev_class=c.oid AND r.rulename<>'_RETURN') AND NOT EXISTS(SELECT 1 FROM pg_attribute a JOIN pg_collation col ON col.oid=a.attcollation WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped AND NOT col.collisdeterministic) AND NOT EXISTS(SELECT 1 FROM pg_constraint k WHERE k.contype='f' AND (k.conrelid=c.oid OR k.confrelid=c.oid)) AND NOT EXISTS(SELECT 1 FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid JOIN pg_namespace n ON n.oid=p.pronamespace WHERE t.tgrelid=c.oid AND NOT t.tgisinternal AND NOT(n.nspname='pollybase_shards' AND p.proname='capture_online_change')) FROM pg_class c JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped WHERE c.oid=$1::regclass GROUP BY c.oid,c.relowner`, qualified).Scan(&oid, &raw, &supported)
	if err != nil || oid != spec.OID || !supported {
		return nil, errors.New("online migration requires source table ownership, SELECT/INSERT/UPDATE/DELETE privileges, and a standalone table without foreign keys, custom triggers, generated columns, or GENERATED ALWAYS identity columns")
	}
	var columns []string
	if json.Unmarshal(raw, &columns) != nil || len(columns) == 0 {
		return nil, errors.New("source columns unavailable")
	}
	return columns, nil
}

func onlineSignature(ctx context.Context, conn interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, spec shardImportSpec) ([]byte, error) {
	var signature []byte
	err := conn.QueryRow(ctx, "SELECT jsonb_build_object('columns',jsonb_agg(jsonb_build_array(attname,atttypid,atttypmod,attnotnull) ORDER BY attnum),'constraints',(SELECT jsonb_agg(pg_get_constraintdef(oid) ORDER BY oid) FROM pg_constraint WHERE conrelid=$1)) FROM pg_attribute WHERE attrelid=$1 AND attnum>0 AND NOT attisdropped", spec.OID).Scan(&signature)
	return signature, err
}

func (s *server) ensureOnlineSource(ctx context.Context, rt *shardRuntime, collection string, spec shardImportSpec) (string, error) {
	conn, err := rt.open(ctx, spec.SourceID)
	if err != nil {
		return "", err
	}
	defer closeShard(conn)
	tx, err := conn.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return "", err
	}
	defer rollbackOnline(tx)
	if _, err = tx.Exec(ctx, "SET LOCAL lock_timeout='2s'; SET LOCAL statement_timeout='10s'; SET LOCAL synchronous_commit=on"); err != nil {
		return "", err
	}
	// One initializer at a time, before taking the relation lock or installing DDL.
	if _, err = tx.Exec(ctx, "SELECT pg_advisory_xact_lock(1347374169,1397244242)"); err != nil {
		return "", err
	}
	if _, err = tx.Exec(ctx, onlineSourceDDL); err != nil {
		return "", err
	}
	var phase string
	err = tx.QueryRow(ctx, "SELECT phase FROM pollybase_shards.online_sources WHERE collection_id=$1", collection).Scan(&phase)
	if err == nil {
		if err = s.checkOnlineSource(ctx, tx, collection, spec); err != nil {
			return "", err
		}
		return phase, tx.Commit(ctx)
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return "", err
	}
	qualified := pgx.Identifier{spec.Schema, spec.Table}.Sanitize()
	if _, err = tx.Exec(ctx, "LOCK TABLE "+qualified+" IN SHARE ROW EXCLUSIVE MODE"); err != nil {
		return "", err
	}
	expectedOID := spec.OID
	if err = validateImportSpec(ctx, tx, &spec); err != nil || spec.OID != expectedOID {
		return "", err
	}
	columns, err := onlineColumns(ctx, tx, spec)
	if err != nil {
		return "", err
	}
	var field string
	if err = s.db.QueryRow(ctx, "SELECT shard_key FROM pollybase_shard_collections WHERE id=$1", collection).Scan(&field); err != nil {
		return "", err
	}
	hasField := false
	for _, column := range columns {
		if column == field {
			hasField = true
		}
	}
	if !hasField {
		if field != "id" {
			return "", errors.New("configured shard key is missing from the source table")
		}
		field = spec.Key
	}
	var scalar bool
	if err = tx.QueryRow(ctx, "SELECT attnotnull AND atttypid IN ('text'::regtype,'varchar'::regtype,'uuid'::regtype,'int2'::regtype,'int4'::regtype,'int8'::regtype,'numeric'::regtype,'date'::regtype,'timestamptz'::regtype) FROM pg_attribute WHERE attrelid=$1 AND attname=$2 AND NOT attisdropped", spec.OID, field).Scan(&scalar); err != nil || !scalar {
		return "", errors.New("online shard key must be NOT NULL text, UUID, integer, numeric, date, or timestamp with timezone")
	}
	encoded, err := onlineSignature(ctx, tx, spec)
	if err != nil {
		return "", err
	}
	if _, err = tx.Exec(ctx, "INSERT INTO pollybase_shards.online_sources VALUES($1,$2,$3,$4,$5,'source')", collection, spec.OID, spec.Key, field, string(encoded)); err != nil {
		return "", err
	}
	trigger := "pollybase_online_" + strings.ReplaceAll(collection, "-", "")
	for _, item := range []struct{ name, events string }{{trigger, "AFTER INSERT OR UPDATE OR DELETE"}, {trigger + "_truncate", "BEFORE TRUNCATE"}} {
		level := "ROW"
		if strings.HasSuffix(item.name, "_truncate") {
			level = "STATEMENT"
		}
		name := pgx.Identifier{item.name}.Sanitize()
		if _, err = tx.Exec(ctx, "CREATE TRIGGER "+name+" "+item.events+" ON "+qualified+" FOR EACH "+level+" EXECUTE FUNCTION pollybase_shards.capture_online_change("+sqlLiteral(collection)+")"); err != nil {
			return "", err
		}
		if _, err = tx.Exec(ctx, "ALTER TABLE "+qualified+" ENABLE ALWAYS TRIGGER "+name); err != nil {
			return "", err
		}
	}
	return "source", tx.Commit(ctx)
}

func (s *server) checkOnlineSource(ctx context.Context, tx pgx.Tx, collection string, spec shardImportSpec) error {
	_, err := onlineColumns(ctx, tx, spec)
	if err != nil {
		return err
	}
	encoded, err := onlineSignature(ctx, tx, spec)
	if err != nil {
		return err
	}
	var valid bool
	err = tx.QueryRow(ctx, "SELECT source_oid=$2 AND key_column=$3 AND columns_json=$4::jsonb FROM pollybase_shards.online_sources WHERE collection_id=$1", collection, spec.OID, spec.Key, string(encoded)).Scan(&valid)
	if err != nil || !valid {
		return errors.New("source identity or columns changed during online migration")
	}
	return nil
}

func (s *server) saveOnlineHead(ctx context.Context, collection, key string, sourceRevision, revision int64) error {
	_, err := s.db.Exec(ctx, `INSERT INTO pollybase_online_heads VALUES($1,$2,$3,$4) ON CONFLICT(collection_id,record_key) DO UPDATE SET source_revision=excluded.source_revision,revision=excluded.revision WHERE pollybase_online_heads.source_revision<=excluded.source_revision`, collection, key, sourceRevision, revision)
	return err
}

// A source-side transaction lock serializes replay workers even across expired
// control-plane leases. Applied flags commit only after immutable target writes.
func (s *server) replayOnlineBatch(ctx context.Context, rt *shardRuntime, collection string, spec shardImportSpec) (int, error) {
	conn, err := rt.open(ctx, spec.SourceID)
	if err != nil {
		return 0, err
	}
	defer closeShard(conn)
	tx, err := conn.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return 0, err
	}
	defer rollbackOnline(tx)
	var locked bool
	if err = tx.QueryRow(ctx, "SELECT pg_try_advisory_xact_lock(hashtextextended($1,731))", collection).Scan(&locked); err != nil || !locked {
		return 0, errors.New("another replay worker is active")
	}
	if _, err = tx.Exec(ctx, "SET LOCAL synchronous_commit=on"); err != nil {
		return 0, err
	}
	if err = s.checkOnlineSource(ctx, tx, collection, spec); err != nil {
		return 0, err
	}
	rows, err := tx.Query(ctx, "SELECT event_id,record_key,partition_key,payload,deleted FROM pollybase_shards.online_events WHERE collection_id=$1 AND NOT applied ORDER BY event_id LIMIT 32 FOR UPDATE", collection)
	if err != nil {
		return 0, err
	}
	type event struct {
		id             int64
		key, partition string
		payload        []byte
		deleted        bool
	}
	events := []event{}
	for rows.Next() {
		var e event
		if err = rows.Scan(&e.id, &e.key, &e.partition, &e.payload, &e.deleted); err != nil {
			rows.Close()
			return 0, err
		}
		events = append(events, e)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return 0, err
	}
	for _, e := range events {
		var applied int64
		if err = s.db.QueryRow(ctx, "SELECT coalesce((SELECT source_revision FROM pollybase_online_heads WHERE collection_id=$1 AND record_key=$2),-1)", collection, e.key).Scan(&applied); err != nil {
			return 0, err
		}
		if e.id > applied {
			payload, err := canonicalShardDocument(e.payload)
			if err != nil {
				return 0, err
			}
			version, _, err := rt.commitWrite(ctx, collection, e.key, e.partition, fmt.Sprintf("online:%s:%d", collection, e.id), "", payload, e.deleted)
			if err != nil {
				return 0, err
			}
			if !e.deleted {
				record, _, err := rt.get(ctx, collection, e.key)
				if err != nil || record.digest != shardDigest(payload) {
					return 0, errors.New("online target verification failed")
				}
			}
			if err = s.saveOnlineHead(ctx, collection, e.key, e.id, version); err != nil {
				return 0, err
			}
		}
		if _, err = tx.Exec(ctx, "UPDATE pollybase_shards.online_events SET applied=true WHERE event_id=$1", e.id); err != nil {
			return 0, err
		}
	}
	receipts, err := tx.Query(ctx, "SELECT request_id,fingerprint,response FROM pollybase_shards.online_requests WHERE collection_id=$1 AND NOT copied ORDER BY request_id LIMIT 32 FOR UPDATE", collection)
	if err != nil {
		return 0, err
	}
	type receipt struct {
		id, fingerprint string
		response        []byte
	}
	requests := []receipt{}
	for receipts.Next() {
		var r receipt
		if err = receipts.Scan(&r.id, &r.fingerprint, &r.response); err != nil {
			receipts.Close()
			return 0, err
		}
		requests = append(requests, r)
	}
	err = receipts.Err()
	receipts.Close()
	if err != nil {
		return 0, err
	}
	for _, r := range requests {
		tag, err := s.db.Exec(ctx, "INSERT INTO pollybase_online_receipts VALUES($1,$2,$3,$4::jsonb-'document') ON CONFLICT(collection_id,request_id) DO UPDATE SET response=pollybase_online_receipts.response WHERE pollybase_online_receipts.fingerprint=excluded.fingerprint", collection, r.id, r.fingerprint, r.response)
		if err != nil || tag.RowsAffected() != 1 {
			return 0, errors.New("online retry receipt conflict")
		}
		if _, err = tx.Exec(ctx, "UPDATE pollybase_shards.online_requests SET copied=true WHERE collection_id=$1 AND request_id=$2", collection, r.id); err != nil {
			return 0, err
		}
	}
	return len(events) + len(requests), tx.Commit(ctx)
}

func (s *server) executeOnlineImport(ctx context.Context, cid, user, collection, job, token string, spec shardImportSpec) error {
	rt := s.shardRuntime(cid, user)
	phase, err := s.ensureOnlineSource(ctx, rt, collection, spec)
	if err != nil {
		return err
	}
	tag, err := s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET capture_ready=true,phase=$3,message='Online capture active. Pollybase reads and writes still use the original table.',updated_at=now() WHERE id=$1 AND lease_token=$2 AND state='running'", job, token, map[bool]string{true: "fenced", false: "copying"}[phase == "fenced"])
	if err != nil || tag.RowsAffected() != 1 {
		return errors.New("online import lease lost")
	}
	if phase != "fenced" {
		var copied bool
		if err = s.db.QueryRow(ctx, "SELECT snapshot_complete FROM pollybase_shard_imports WHERE id=$1", job).Scan(&copied); err != nil {
			return err
		}
		if !copied {
			if err = s.executeShardSnapshot(ctx, cid, user, collection, job, token, spec); err != nil {
				return err
			}
			if _, err = s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET snapshot_complete=true WHERE id=$1 AND lease_token=$2", job, token); err != nil {
				return err
			}
		}
		_, err = s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET phase='catching_up',message='Snapshot copied. Replaying concurrent changes while the source remains authoritative.' WHERE id=$1 AND lease_token=$2", job, token)
		if err != nil {
			return err
		}
		for {
			n, err := s.replayOnlineBatch(ctx, rt, collection, spec)
			if err != nil {
				return err
			}
			if n < 32 {
				break
			}
			if ctx.Err() != nil {
				return ctx.Err()
			}
		}
		var approved bool
		if err = s.db.QueryRow(ctx, "SELECT cutover_requested FROM pollybase_shard_imports WHERE id=$1", job).Scan(&approved); err != nil {
			return err
		}
		if !approved {
			tag, err = s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET state='queued',phase='awaiting_cutover',message='Copy is ready. Source traffic remains active. Switch all applications to Pollybase, then explicitly confirm cutover.',lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=$1 AND lease_token=$2 AND state='running'", job, token)
			if err != nil || tag.RowsAffected() != 1 {
				return errors.New("online import lease lost")
			}
			return nil
		}
		conn, err := rt.open(ctx, spec.SourceID)
		if err != nil {
			return err
		}
		fence, err := conn.BeginTx(ctx, pgx.TxOptions{})
		if err != nil {
			closeShard(conn)
			return err
		}
		_, err = fence.Exec(ctx, "SET LOCAL lock_timeout='2s'; SET LOCAL synchronous_commit=on")
		if err == nil {
			_, err = fence.Exec(ctx, "UPDATE pollybase_shards.online_sources SET phase='fenced' WHERE collection_id=$1", collection)
		}
		if err == nil {
			err = fence.Commit(ctx)
		}
		rollbackOnline(fence)
		closeShard(conn)
		if err != nil {
			return err
		}
	}
	_, err = s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET phase='fenced',message='Source writes are fenced. Finishing the verified journal and retry receipts before switching routing.' WHERE id=$1 AND lease_token=$2", job, token)
	if err != nil {
		return err
	}
	for {
		n, err := s.replayOnlineBatch(ctx, rt, collection, spec)
		if err != nil {
			return err
		}
		if n == 0 {
			break
		}
	}
	// Pin the original relation through the ownership switch. Final validation
	// must not race a table replacement, key change, or outstanding replay worker.
	conn, err := rt.open(ctx, spec.SourceID)
	if err != nil {
		return err
	}
	defer closeShard(conn)
	final, err := conn.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return err
	}
	defer rollbackOnline(final)
	if _, err = final.Exec(ctx, "SET LOCAL lock_timeout='2s'; SELECT pg_advisory_xact_lock(hashtextextended($1,731))", collection); err != nil {
		return err
	}
	if _, err = final.Exec(ctx, "LOCK TABLE "+pgx.Identifier{spec.Schema, spec.Table}.Sanitize()+" IN ACCESS SHARE MODE"); err != nil {
		return err
	}
	checked := spec
	if err = validateImportSpec(ctx, final, &checked); err != nil || checked.OID != spec.OID {
		return errors.New("source table definition changed before cutover")
	}
	if err = s.checkOnlineSource(ctx, final, collection, spec); err != nil {
		return err
	}
	var clean bool
	if err = final.QueryRow(ctx, "SELECT phase='fenced' AND NOT EXISTS(SELECT 1 FROM pollybase_shards.online_events WHERE collection_id=$1 AND NOT applied) AND NOT EXISTS(SELECT 1 FROM pollybase_shards.online_requests WHERE collection_id=$1 AND NOT copied) FROM pollybase_shards.online_sources WHERE collection_id=$1", collection).Scan(&clean); err != nil || !clean {
		return errors.New("online cutover journal is not drained")
	}
	tag, err = s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET state='succeeded',phase='managed',message='Online migration verified. Pollybase now routes to the managed shards. Original source rows are retained and source writes remain fenced.',lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=$1 AND lease_token=$2 AND state='running' AND lease_until>now()", job, token)
	if err != nil || tag.RowsAffected() != 1 {
		return errors.New("online cutover lost its lease")
	}
	return final.Commit(ctx)
}
