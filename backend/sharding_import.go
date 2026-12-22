package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/jackc/pgx/v5"
	"net/http"
	"strings"
	"time"
)

type shardImportSpec struct {
	Relational         bool            `json:"relational,omitempty"`
	ConfirmMaintenance bool            `json:"confirmMaintenance,omitempty"`
	TableSpec          *shardTableSpec `json:"-"`
	SourceID           string          `json:"sourceId"`
	Schema             string          `json:"schema"`
	Table              string          `json:"table"`
	Key                string          `json:"key"`
	OID                uint32          `json:"-"`
	Mode               string          `json:"mode,omitempty"`
	ConfirmOnline      bool            `json:"confirmOnline,omitempty"`
}
type shardImportTable struct {
	Schema   string   `json:"schema"`
	Name     string   `json:"name"`
	OID      uint32   `json:"oid"`
	Key      string   `json:"key"`
	Columns  []string `json:"columns"`
	Blockers []string `json:"blockers"`
}

func inspectImportTables(ctx context.Context, conn interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}) ([]shardImportTable, error) {
	const query = `SELECT coalesce(jsonb_agg(t ORDER BY t.schema,t.name),'[]'::jsonb) FROM (
 SELECT n.nspname AS schema,c.relname AS name,c.oid::bigint AS oid,c.relrowsecurity OR c.relforcerowsecurity AS rls,
 has_table_privilege(c.oid,'SELECT') AS readable,
 coalesce((SELECT jsonb_agg(a.attname ORDER BY a.attnum) FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped),'[]'::jsonb) AS columns,
 coalesce((SELECT a.attname FROM pg_index i JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=i.indkey[0] JOIN pg_type p ON p.oid=a.atttypid WHERE i.indrelid=c.oid AND i.indisprimary AND i.indisvalid AND i.indnkeyatts=1 AND p.typnamespace='pg_catalog'::regnamespace AND p.typname IN ('text','varchar','uuid','int2','int4','int8') LIMIT 1),'') AS key
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind='r' AND n.nspname !~ '^(pg_|pollybase_|supabase_)' AND n.nspname NOT IN ('information_schema','auth','storage','realtime','extensions','vault','graphql','graphql_public','cron','net') AND c.relname !~ '^pollybase_' ORDER BY n.nspname,c.relname LIMIT 128
 )t`
	var raw []byte
	if err := conn.QueryRow(ctx, query).Scan(&raw); err != nil {
		return nil, err
	}
	var tables []struct {
		Schema   string   `json:"schema"`
		Name     string   `json:"name"`
		OID      uint32   `json:"oid"`
		Key      string   `json:"key"`
		Columns  []string `json:"columns"`
		RLS      bool     `json:"rls"`
		Readable bool     `json:"readable"`
	}
	if json.Unmarshal(raw, &tables) != nil {
		return nil, errors.New("source catalog unavailable")
	}
	result := []shardImportTable{}
	for _, table := range tables {
		item := shardImportTable{table.Schema, table.Name, table.OID, table.Key, table.Columns, []string{}}
		if table.Key == "" {
			item.Blockers = append(item.Blockers, "A single-column text, UUID, or integer primary key is required.")
		}
		if table.RLS {
			item.Blockers = append(item.Blockers, "Row-level security requires an explicit export policy; automatic import is blocked.")
		}
		if !table.Readable {
			item.Blockers = append(item.Blockers, "The connection role cannot read this table.")
		}
		result = append(result, item)
	}
	return result, nil
}
func validateImportSpec(ctx context.Context, conn interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, spec *shardImportSpec) error {
	if !nativeSchemaAllowed(spec.Schema) || len(spec.Table) == 0 || len(spec.Table) > 63 || len(spec.Key) == 0 || len(spec.Key) > 63 {
		return errors.New("invalid import table")
	}
	tables, err := inspectImportTables(ctx, conn)
	if err != nil {
		return err
	}
	for _, table := range tables {
		if table.Schema == spec.Schema && table.Name == spec.Table && table.Key == spec.Key {
			if len(table.Blockers) > 0 {
				return errors.New("source table is not eligible for import")
			}
			spec.OID = table.OID
			return nil
		}
	}
	return errors.New("source table or primary key changed")
}
func scalarImportKey(payload []byte, field, fallback string) (string, error) {
	var object map[string]json.RawMessage
	if json.Unmarshal(payload, &object) != nil {
		return "", errors.New("invalid source row")
	}
	raw, ok := object[field]
	if !ok {
		if fallback != "" {
			return fallback, nil
		}
		return "", errors.New("source row is missing its shard key")
	}
	var scalar any
	decoder := json.NewDecoder(strings.NewReader(string(raw)))
	decoder.UseNumber()
	if decoder.Decode(&scalar) != nil {
		return "", errors.New("invalid source key")
	}
	var result string
	switch value := scalar.(type) {
	case string:
		result = value
	case json.Number:
		result = string(value)
	default:
		return "", errors.New("source keys must be strings or numbers")
	}
	if result == "" || len(result) > 256 || strings.ContainsAny(result, "\x00\r\n/") {
		return "", errors.New("source key must be 1–256 bytes without slashes or control characters")
	}
	return result, nil
}
func (s *server) shardImportSources(w http.ResponseWriter, r *http.Request, user, cid string) {
	source := r.URL.Query().Get("sourceId")
	if !uuidPattern.MatchString(source) {
		fail(w, 400, "Choose a PostgreSQL source connection.")
		return
	}
	conn, err := s.shardRuntime(cid, user).open(r.Context(), source)
	if err != nil {
		fail(w, 503, "Could not open the source database.")
		return
	}
	defer closeShard(conn)
	tables, err := inspectImportTables(r.Context(), conn)
	if err != nil {
		fail(w, 503, "Could not inspect source tables.")
		return
	}
	respond(w, 200, map[string]any{"tables": tables})
}
func (s *server) runShardImportWorker(ctx context.Context) {
	timer := time.NewTicker(time.Second)
	defer timer.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-timer.C:
		}
		_, _ = s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET state='needs_review',message='The import worker stopped. Partial data remains unavailable. Start a new collection to take a fresh snapshot.',updated_at=now() WHERE mode='snapshot' AND state='running' AND lease_until<now()")
		_, _ = s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET state='queued',lease_token=NULL,lease_until=NULL,message='Resuming online migration after an expired worker lease.',updated_at=now() WHERE mode='online' AND state='running' AND lease_until<now()")
		tx, err := s.db.Begin(ctx)
		if err != nil {
			continue
		}
		var job, collection, cid, user string
		var spec shardImportSpec
		err = tx.QueryRow(ctx, "SELECT i.id,i.collection_id,c.cluster_id,k.user_id,i.source_id,i.schema_name,i.table_name,i.key_column,i.source_oid,i.mode FROM pollybase_shard_imports i JOIN pollybase_shard_collections c ON c.id=i.collection_id JOIN pollybase_clusters k ON k.id=c.cluster_id WHERE "+activeShardPolicySQL+" AND i.state='queued' AND i.updated_at<now()-interval '2 seconds' ORDER BY i.created_at FOR UPDATE OF i SKIP LOCKED LIMIT 1").Scan(&job, &collection, &cid, &user, &spec.SourceID, &spec.Schema, &spec.Table, &spec.Key, &spec.OID, &spec.Mode)
		if err != nil {
			_ = tx.Rollback(ctx)
			continue
		}
		token := id()
		if _, err = tx.Exec(ctx, "UPDATE pollybase_shard_imports SET state='running',lease_token=$2,lease_until=now()+interval '90 seconds',message='Copying a consistent source snapshot. Source writes after this snapshot are not synchronized.',updated_at=now() WHERE id=$1", job, token); err != nil {
			_ = tx.Rollback(ctx)
			continue
		}
		if tx.Commit(ctx) != nil {
			continue
		}
		operation, stop := context.WithTimeout(ctx, 30*time.Minute)
		finished := make(chan struct{})
		go func() {
			beat := time.NewTicker(15 * time.Second)
			defer beat.Stop()
			for {
				select {
				case <-operation.Done():
					return
				case <-finished:
					return
				case <-beat.C:
					tag, e := s.db.Exec(operation, "UPDATE pollybase_shard_imports SET lease_until=now()+interval '90 seconds',updated_at=now() WHERE id=$1 AND lease_token=$2 AND state='running'", job, token)
					if e != nil || tag.RowsAffected() != 1 {
						stop()
						return
					}
				}
			}
		}()
		err = s.executeShardImport(operation, cid, user, collection, job, token, spec)
		close(finished)
		stop()
		if err != nil {
			cleanup, done := context.WithTimeout(context.Background(), 5*time.Second)
			_, _ = s.db.Exec(cleanup, "UPDATE pollybase_shard_imports SET state='failed',message='Import could not finish or verify every destination. Partial data remains unavailable. Source rows were not removed.',lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=$1 AND lease_token=$2 AND state='running'", job, token)
			_, _ = s.db.Exec(cleanup, "UPDATE pollybase_shard_imports SET message=$2 WHERE id=$1 AND state='failed' AND EXISTS(SELECT 1 FROM pollybase_shard_collections c WHERE c.id=collection_id AND c.table_spec IS NOT NULL)", job, "Table migration paused: "+shardTableMessage(err)+" Originals are preserved; enrolled tables may remain write-frozen. Resolve the issue, then retry this migration.")
			if spec.Mode == "online" {
				_, _ = s.db.Exec(cleanup, "UPDATE pollybase_shard_imports SET state='queued',message='Online migration will retry. Reads still use the source; fenced writes wait for recovery.',updated_at=now() WHERE id=$1 AND state='failed' AND EXISTS(SELECT 1 FROM pollybase_shard_collections c WHERE c.id=collection_id AND "+activeShardPolicySQL+")", job)
			}
			done()
		}
	}
}
func (s *server) executeShardImport(ctx context.Context, cid, user, collection, job, token string, spec shardImportSpec) error {
	activity, release, guardErr := shardActivity(ctx, s.db, collection)
	if guardErr != nil {
		return guardErr
	}
	defer release()
	ctx = activity
	if table, e := s.shardRuntime(cid, user).tableSpec(ctx, collection); e != nil {
		return e
	} else if table != nil {
		return s.executeTableImport(ctx, cid, user, collection, job, token, *table)
	}
	if spec.Mode == "online" {
		return s.executeOnlineImport(ctx, cid, user, collection, job, token, spec)
	}
	return s.executeShardSnapshot(ctx, cid, user, collection, job, token, spec)
}
func (s *server) executeShardSnapshot(ctx context.Context, cid, user, collection, job, token string, spec shardImportSpec) error {
	runtime := s.shardRuntime(cid, user)
	conn, err := runtime.open(ctx, spec.SourceID)
	if err != nil {
		return err
	}
	defer closeShard(conn)
	source, err := conn.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return err
	}
	defer func() {
		cleanup, done := context.WithTimeout(context.Background(), 2*time.Second)
		defer done()
		_ = source.Rollback(cleanup)
	}()
	if _, err = source.Exec(ctx, "SET LOCAL statement_timeout='5min'"); err != nil {
		return err
	}
	// Pin the reviewed relation with a read lock. SELECT access remains concurrent
	// with source DML; repeatable-read supplies one consistent snapshot.
	qualified := pgx.Identifier{spec.Schema, spec.Table}.Sanitize()
	if _, err = source.Exec(ctx, "LOCK TABLE "+qualified+" IN ACCESS SHARE MODE"); err != nil {
		return err
	}
	var currentOID uint32
	if source.QueryRow(ctx, "SELECT $1::regclass::oid", qualified).Scan(&currentOID) != nil || currentOID != spec.OID {
		return errors.New("source table identity changed")
	}
	checked := spec
	if err = validateImportSpec(ctx, source, &checked); err != nil || checked.OID != spec.OID {
		return errors.New("source table definition changed")
	}
	var shardKey string
	if err = s.db.QueryRow(ctx, "SELECT shard_key FROM pollybase_shard_collections WHERE id=$1", collection).Scan(&shardKey); err != nil {
		return err
	}
	if _, err = s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET snapshot_at=now() WHERE id=$1 AND lease_token=$2", job, token); err != nil {
		return err
	}
	cursor := pgx.Identifier{"pollybase_import_rows"}.Sanitize()
	if _, err = source.Exec(ctx, "DECLARE "+cursor+" NO SCROLL CURSOR FOR SELECT to_jsonb(t) FROM "+qualified+" t"); err != nil {
		return err
	}
	imported := int64(0)
	for {
		rows, e := source.Query(ctx, "FETCH FORWARD 32 FROM "+cursor)
		if e != nil {
			return e
		}
		batch := [][]byte{}
		for rows.Next() {
			var payload []byte
			if e = rows.Scan(&payload); e != nil {
				rows.Close()
				return e
			}
			batch = append(batch, payload)
		}
		e = rows.Err()
		rows.Close()
		if e != nil {
			return e
		}
		if len(batch) == 0 {
			break
		}
		for _, payload := range batch {
			if len(payload) > 256*1024 {
				return errors.New("source row exceeds the record size limit")
			}
			canonical, e := canonicalShardDocument(payload)
			if e != nil {
				return e
			}
			key, e := scalarImportKey(canonical, spec.Key, "")
			if e != nil {
				return e
			}
			fallback := ""
			if shardKey == "id" {
				fallback = key
			}
			partition, e := scalarImportKey(canonical, shardKey, fallback)
			if e != nil {
				return e
			}
			req := job + ":" + shardDigest([]byte(key))
			if spec.Mode == "online" {
				req += ":" + shardDigest(canonical)
			}
			version, _, e := runtime.commitWrite(ctx, collection, key, partition, req, "0", canonical, false)
			if e != nil {
				if spec.Mode == "online" && e.Error() == "record version changed; read it and retry with its current version" {
					imported++
					continue
				}
				return e
			}
			// Reads are hidden from clients until completion, but verify the exact
			// committed bytes through the same shard read route before activation.
			record, _, e := runtime.get(ctx, collection, key)
			if e != nil || record.digest != shardDigest(canonical) {
				return errors.New("imported row verification failed")
			}
			if spec.Mode == "online" {
				if e = s.saveOnlineHead(ctx, collection, key, 0, version); e != nil {
					return e
				}
			}
			imported++
		}
		tag, e := s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET imported=$3,updated_at=now() WHERE id=$1 AND lease_token=$2 AND state='running' AND lease_until>now()", job, token, imported)
		if e != nil {
			return e
		}
		if tag.RowsAffected() != 1 {
			return errors.New("import lease lost")
		}
	}
	if err = source.Commit(ctx); err != nil {
		return err
	}
	if spec.Mode == "online" {
		return nil
	}
	tag, err := s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET state='succeeded',message='Snapshot import verified. Use Pollybase API for reads and all future writes; original source tables remain unchanged.',imported=$3,lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=$1 AND lease_token=$2 AND state='running' AND lease_until>now()", job, token, imported)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return fmt.Errorf("import activation lost its lease")
	}
	return nil
}
