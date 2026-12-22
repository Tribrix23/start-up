package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"pollybase/backend/internal/sharding"
)

var errOnlineFenced = errors.New("online source fenced")

type onlineInput struct {
	document                               []byte
	partition, request, match, fingerprint string
	raw                                    []byte
}

func parseOnlineInput(w http.ResponseWriter, r *http.Request, key string) (onlineInput, bool) {
	result := onlineInput{document: []byte("{}"), request: r.Header.Get("Idempotency-Key"), match: strings.Trim(r.Header.Get("If-Match"), "\"")}
	if key == "" || len(key) > 256 || strings.ContainsAny(key, "\x00\r\n/") || len(result.request) < 8 || len(result.request) > 128 || strings.ContainsAny(result.request, "\x00\r\n") {
		fail(w, 400, "Send a valid record key and an Idempotency-Key of 8–128 characters.")
		return result, false
	}
	if r.Method == "PUT" {
		raw, err := io.ReadAll(io.LimitReader(r.Body, 300*1024+1))
		if err != nil || len(raw) > 300*1024 {
			fail(w, 400, "Record request is too large.")
			return result, false
		}
		result.raw = raw
		r.Body = io.NopCloser(bytes.NewReader(raw))
		var input struct {
			Document  json.RawMessage `json:"document"`
			Partition string          `json:"partitionKey"`
		}
		if !strictShardJSON(w, r, &input) {
			return result, false
		}
		payload, err := canonicalShardDocument(input.Document)
		if err != nil || len(payload) > 256*1024 || len(input.Partition) > 256 || strings.ContainsAny(input.Partition, "\x00\r\n/") {
			fail(w, 400, "Provide a document within the record limits.")
			return result, false
		}
		result.document = payload
		result.partition = input.Partition
	}
	result.fingerprint = shardDigest(append([]byte(r.Method+"\x00"+key+"\x00"+result.partition+"\x00"+result.match+"\x00"), result.document...))
	return result, true
}

func (s *server) onlineRequestReceipt(ctx context.Context, collection string, input onlineInput) ([]byte, error) {
	var fingerprint string
	var response []byte
	err := s.db.QueryRow(ctx, "SELECT fingerprint,response FROM pollybase_online_receipts WHERE collection_id=$1 AND request_id=$2", collection, input.request).Scan(&fingerprint, &response)
	if err == nil && fingerprint != input.fingerprint {
		return nil, onlineConflict("Idempotency key was already used with another request.")
	}
	return response, err
}
func onlineResponse(w http.ResponseWriter, body []byte) {
	var result map[string]any
	_ = json.Unmarshal(body, &result)
	if version, ok := result["version"].(string); ok {
		w.Header().Set("ETag", strconv.Quote(version))
	}
	respond(w, 200, json.RawMessage(body))
}

// Returns false only when it is safe for the usual managed-record handler to
// proceed. A fenced source is never treated as a missing record or stale fallback.
func (s *server) serveOnlineImport(w http.ResponseWriter, r *http.Request, rt *shardRuntime, collection string, parts []string, complete, ready bool) bool {
	record := len(parts) == 7 && parts[5] == "records"
	listing := len(parts) == 6 && parts[5] == "records" && r.Method == "GET"
	querying := len(parts) == 6 && parts[5] == "query" && r.Method == "POST"
	if !record && !listing && !querying {
		return false
	}
	write := record && (r.Method == "PUT" || r.Method == "DELETE")
	if complete && !write {
		return false
	}
	var input onlineInput
	if write {
		var ok bool
		input, ok = parseOnlineInput(w, r, parts[6])
		if !ok {
			return true
		}
	}
	if complete {
		response, err := s.onlineRequestReceipt(r.Context(), collection, input)
		if err == nil {
			onlineResponse(w, response)
			return true
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			var conflict *onlineClientError
			if errors.As(err, &conflict) {
				fail(w, conflict.status, conflict.message)
			} else {
				fail(w, 503, "Migration retry receipts are temporarily unavailable.")
			}
			return true
		}
		if strings.HasPrefix(input.match, "source-") {
			fail(w, 409, "Migration switched owners. Read the record again and use its current version.")
			return true
		}
		if r.Method == "PUT" {
			r.Body = io.NopCloser(bytes.NewReader(input.raw))
		}
		return false
	}
	if !ready {
		fail(w, 503, "Online capture is being prepared. Retry before switching application traffic to this collection.")
		return true
	}
	if record && r.Method != "GET" && !write {
		fail(w, 405, "Unsupported record action.")
		return true
	}
	if record && (parts[6] == "" || len(parts[6]) > 256) {
		fail(w, 400, "Invalid record key.")
		return true
	}
	var spec shardImportSpec
	if err := s.db.QueryRow(r.Context(), "SELECT source_id,schema_name,table_name,key_column,source_oid FROM pollybase_shard_imports WHERE collection_id=$1", collection).Scan(&spec.SourceID, &spec.Schema, &spec.Table, &spec.Key, &spec.OID); err != nil {
		fail(w, 503, "Online source metadata unavailable.")
		return true
	}
	operation, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()
	for {
		response, err := s.onlineSourceOperation(operation, rt, collection, spec, r, parts, input)
		if err == nil {
			onlineResponse(w, response)
			return true
		}
		if !errors.Is(err, errOnlineFenced) {
			var conflict *onlineClientError
			if errors.As(err, &conflict) {
				fail(w, conflict.status, conflict.message)
			} else {
				fail(w, 503, "Online source request could not complete. Retry writes with the same Idempotency-Key.")
			}
			return true
		}
		var switched bool
		if s.db.QueryRow(operation, "SELECT state='succeeded' FROM pollybase_shard_imports WHERE collection_id=$1", collection).Scan(&switched) == nil && switched {
			if r.Method == "PUT" {
				r.Body = io.NopCloser(bytes.NewReader(input.raw))
			}
			// Re-enter the receipt bridge and conditional-version translation exactly once.
			return s.serveOnlineImport(w, r, rt, collection, parts, true, true)
		}
		select {
		case <-operation.Done():
			fail(w, 503, "Migration cutover is finishing or awaiting recovery. Retry with the same Idempotency-Key.")
			return true
		case <-time.After(50 * time.Millisecond):
		}
	}
}

type onlineClientError struct {
	status  int
	message string
}

func (e *onlineClientError) Error() string { return e.message }
func onlineBad(message string) error       { return &onlineClientError{400, message} }
func onlineConflict(message string) error  { return &onlineClientError{409, message} }

func (s *server) onlineSourceOperation(ctx context.Context, rt *shardRuntime, collection string, spec shardImportSpec, r *http.Request, parts []string, input onlineInput) ([]byte, error) {
	conn, err := rt.open(ctx, spec.SourceID)
	if err != nil {
		return nil, err
	}
	defer closeShard(conn)
	tx, err := conn.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return nil, err
	}
	defer rollbackOnline(tx)
	if _, err = tx.Exec(ctx, "SET LOCAL lock_timeout='2s'; SET LOCAL statement_timeout='5s'; SET LOCAL synchronous_commit=on"); err != nil {
		return nil, err
	}
	var phase, field string
	if err = tx.QueryRow(ctx, "SELECT phase,shard_column FROM pollybase_shards.online_sources WHERE collection_id=$1 FOR SHARE", collection).Scan(&phase, &field); err != nil {
		return nil, err
	}
	if err = s.checkOnlineSource(ctx, tx, collection, spec); err != nil {
		return nil, err
	}
	if len(parts) == 6 {
		return s.queryOnlineSource(ctx, tx, collection, spec, field, r, parts[5] == "records")
	}
	key := parts[6]
	qualified := pgx.Identifier{spec.Schema, spec.Table}.Sanitize()
	pk := pgx.Identifier{spec.Key}.Sanitize()
	if r.Method == "PUT" || r.Method == "DELETE" {
		if phase == "fenced" {
			return nil, errOnlineFenced
		}
		if _, err = tx.Exec(ctx, "SELECT pg_advisory_xact_lock(hashtextextended($1,732))", collection+":"+input.request); err != nil {
			return nil, err
		}
		var prior string
		var receipt []byte
		err = tx.QueryRow(ctx, "SELECT fingerprint,response FROM pollybase_shards.online_requests WHERE collection_id=$1 AND request_id=$2", collection, input.request).Scan(&prior, &receipt)
		if err == nil {
			if prior != input.fingerprint {
				return nil, onlineConflict("Idempotency key was already used with another request.")
			}
			return receipt, tx.Commit(ctx)
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return nil, err
		}
		if _, err = tx.Exec(ctx, "SELECT pg_advisory_xact_lock(hashtextextended($1,733))", collection+":"+key); err != nil {
			return nil, err
		}
	}
	var document []byte
	var version int64
	if r.Method == "GET" {
		err = tx.QueryRow(ctx, "SELECT to_jsonb(t),coalesce((SELECT revision FROM pollybase_shards.online_versions WHERE collection_id=$2 AND record_key=$1),0) FROM "+qualified+" t WHERE "+pk+"::text=$1", key, collection).Scan(&document, &version)
	} else {
		err = tx.QueryRow(ctx, "SELECT to_jsonb(t) FROM "+qualified+" t WHERE "+pk+"::text=$1 FOR UPDATE", key).Scan(&document)
	}
	exists := err == nil
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}
	if r.Method != "GET" {
		if err = tx.QueryRow(ctx, "SELECT coalesce((SELECT revision FROM pollybase_shards.online_versions WHERE collection_id=$1 AND record_key=$2),0)", collection, key).Scan(&version); err != nil {
			return nil, err
		}
	}
	if r.Method == "GET" {
		if !exists {
			return nil, &onlineClientError{404, "Record not found."}
		}
		response, err := s.sourceRecordResponse(ctx, collection, key, field, document, version, false)
		if err != nil {
			return nil, err
		}
		return response, tx.Commit(ctx)
	}
	if input.match != "" && !(input.match == "0" && !exists) && !(exists && input.match == fmt.Sprintf("source-%d", version)) {
		return nil, onlineConflict("Record version changed; read it and retry with its current version.")
	}
	if r.Method == "PUT" {
		columns, err := onlineColumns(ctx, tx, spec)
		if err != nil {
			return nil, err
		}
		var object map[string]json.RawMessage
		_ = json.Unmarshal(input.document, &object)
		if len(object) != len(columns) {
			return nil, onlineBad("During online migration, PUT must include every source table column.")
		}
		names := []string{}
		selected := []string{}
		updates := []string{}
		for _, column := range columns {
			if _, ok := object[column]; !ok {
				return nil, onlineBad("During online migration, PUT must include every source table column.")
			}
			name := pgx.Identifier{column}.Sanitize()
			names = append(names, name)
			selected = append(selected, "r."+name)
			if column != spec.Key {
				updates = append(updates, name+"=excluded."+name)
			}
		}
		actual, err := scalarImportKey(input.document, spec.Key, "")
		if err != nil || actual != key {
			return nil, onlineBad("The document primary key must match the record URL.")
		}
		partition, err := scalarImportKey(input.document, field, "")
		if err != nil || input.partition != "" && input.partition != partition {
			return nil, onlineBad("Partition key must match the source row's configured shard key.")
		}
		if len(updates) == 0 {
			updates = append(updates, pk+"=excluded."+pk)
		}
		action := "DO UPDATE SET " + strings.Join(updates, ",")
		if input.match == "0" {
			action = "DO NOTHING"
		}
		err = tx.QueryRow(ctx, "INSERT INTO "+qualified+" AS stored ("+strings.Join(names, ",")+") SELECT "+strings.Join(selected, ",")+" FROM jsonb_populate_record(NULL::"+qualified+",$1::jsonb) r ON CONFLICT ("+pk+") "+action+" RETURNING to_jsonb(stored)", string(input.document)).Scan(&document)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, onlineConflict("Record version changed; read it and retry with its current version.")
		}
		if err != nil {
			return nil, onlineBad("The row violates source types, constraints, or immutable-key requirements.")
		}
	} else {
		if exists {
			if _, err = tx.Exec(ctx, "DELETE FROM "+qualified+" WHERE "+pk+"::text=$1", key); err != nil {
				return nil, err
			}
		} else {
			document = []byte("{}")
			version = 0
		}
	}
	if exists || r.Method == "PUT" {
		if err = tx.QueryRow(ctx, "SELECT revision FROM pollybase_shards.online_versions WHERE collection_id=$1 AND record_key=$2", collection, key).Scan(&version); err != nil {
			return nil, err
		}
	}
	response, err := s.sourceRecordResponse(ctx, collection, key, field, document, version, true)
	if err != nil {
		return nil, err
	}
	if _, err = tx.Exec(ctx, "INSERT INTO pollybase_shards.online_requests(collection_id,request_id,fingerprint,response) VALUES($1,$2,$3,$4)", collection, input.request, input.fingerprint, string(response)); err != nil {
		return nil, err
	}
	return response, tx.Commit(ctx)
}

func (s *server) sourceRecordResponse(ctx context.Context, collection, key, field string, document []byte, version int64, committed bool) ([]byte, error) {
	partition, err := scalarImportKey(document, field, key)
	if err != nil {
		return nil, err
	}
	var seed string
	var count int
	if err = s.db.QueryRow(ctx, "SELECT seed,bucket_count FROM pollybase_shard_collections WHERE id=$1", collection).Scan(&seed, &count); err != nil {
		return nil, err
	}
	bucket, err := sharding.BucketForKey(seed, count, []byte(partition))
	if err != nil {
		return nil, err
	}
	response := map[string]any{"key": key, "version": fmt.Sprintf("source-%d", version), "bucket": bucket, "owner": "source"}
	if committed {
		response["committed"] = true
	} else {
		response["document"] = json.RawMessage(document)
	}
	return json.Marshal(response)
}

func (s *server) queryOnlineSource(ctx context.Context, tx pgx.Tx, collection string, spec shardImportSpec, field string, r *http.Request, listing bool) ([]byte, error) {
	var input struct {
		Partition string                     `json:"partitionKey"`
		Cursor    string                     `json:"cursor"`
		Limit     int                        `json:"limit"`
		Where     map[string]json.RawMessage `json:"where"`
	}
	if listing {
		input.Partition = r.URL.Query().Get("partitionKey")
		input.Cursor = r.URL.Query().Get("cursor")
		input.Limit, _ = strconv.Atoi(r.URL.Query().Get("limit"))
	} else {
		decoder := json.NewDecoder(io.LimitReader(r.Body, 300*1024+1))
		decoder.DisallowUnknownFields()
		if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") || decoder.Decode(&input) != nil || decoder.Decode(&struct{}{}) != io.EOF {
			return nil, onlineBad("Invalid query request.")
		}
	}
	if input.Limit == 0 {
		input.Limit = 25
	}
	if input.Limit < 1 || input.Limit > 100 || len(input.Partition) > 256 || len(input.Cursor) > 256 || len(input.Where) > 8 {
		return nil, onlineBad("Choose limit 1–100, valid cursor/partition keys, and up to eight scalar filters.")
	}
	pk := pgx.Identifier{spec.Key}.Sanitize()
	qualified := pgx.Identifier{spec.Schema, spec.Table}.Sanitize()
	args := []any{input.Cursor}
	conditions := []string{"t." + pk + "::text COLLATE \"C\">$1"}
	if input.Partition != "" {
		args = append(args, input.Partition)
		conditions = append(conditions, fmt.Sprintf("t.%s::text=$%d", pgx.Identifier{field}.Sanitize(), len(args)))
	}
	for key, value := range input.Where {
		if key == "" || len(key) > 128 {
			return nil, onlineBad("Invalid query field.")
		}
		if _, err := queryScalar(value); err != nil {
			return nil, onlineBad("Only top-level scalar equality filters are supported.")
		}
		args = append(args, key, string(value))
		conditions = append(conditions, fmt.Sprintf("to_jsonb(t)->$%d=$%d::jsonb", len(args)-1, len(args)))
	}
	args = append(args, input.Limit+1)
	rows, err := tx.Query(ctx, "SELECT t."+pk+"::text,to_jsonb(t),coalesce((SELECT revision FROM pollybase_shards.online_versions v WHERE v.collection_id="+sqlLiteral(collection)+"::uuid AND v.record_key=t."+pk+"::text),0) FROM "+qualified+" t WHERE "+strings.Join(conditions, " AND ")+" ORDER BY t."+pk+"::text COLLATE \"C\" LIMIT "+fmt.Sprint(input.Limit+1), args[:len(args)-1]...)
	if err != nil {
		return nil, err
	}
	type result struct {
		key     string
		payload []byte
		version int64
	}
	found := []result{}
	for rows.Next() {
		var row result
		if err = rows.Scan(&row.key, &row.payload, &row.version); err != nil {
			rows.Close()
			return nil, err
		}
		found = append(found, row)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return nil, err
	}
	next := ""
	if len(found) > input.Limit {
		found = found[:input.Limit]
		next = found[len(found)-1].key
	}
	keys := []string{}
	records := []json.RawMessage{}
	for _, item := range found {
		keys = append(keys, item.key)
		if !listing {
			body, err := s.sourceRecordResponse(ctx, collection, item.key, field, item.payload, item.version, false)
			if err != nil {
				return nil, err
			}
			records = append(records, body)
		}
	}
	response := map[string]any{"nextCursor": next, "snapshot": false, "owner": "source"}
	if listing {
		response["keys"] = keys
	} else {
		response["records"] = records
		response["scanned"] = len(found)
	}
	body, err := json.Marshal(response)
	if err != nil {
		return nil, err
	}
	return body, tx.Commit(ctx)
}
