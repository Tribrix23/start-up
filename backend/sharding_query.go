package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"github.com/jackc/pgx/v5"
	"math/big"
	"net/http"
	"strconv"
	"strings"
)

func queryScalar(raw json.RawMessage) (any, error) {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	var value any
	if decoder.Decode(&value) != nil {
		return nil, errors.New("invalid value")
	}
	switch typed := value.(type) {
	case nil, bool, string:
		return typed, nil
	case json.Number:
		text := string(typed)
		if len(text) > 128 {
			return nil, errors.New("number is too long")
		}
		if index := strings.IndexAny(text, "eE"); index >= 0 {
			exp, e := strconv.Atoi(text[index+1:])
			if e != nil || exp > 1024 || exp < -1024 {
				return nil, errors.New("number exponent is out of range")
			}
		}
		rational, ok := new(big.Rat).SetString(text)
		if !ok {
			return nil, errors.New("invalid numeric value")
		}
		return rational, nil
	default:
		return nil, errors.New("only scalar equality filters are supported")
	}
}
func equalQueryScalar(a, b any) bool {
	if number, ok := a.(*big.Rat); ok {
		other, ok := b.(*big.Rat)
		return ok && number.Cmp(other) == 0
	}
	switch value := a.(type) {
	case nil:
		return b == nil
	case string:
		other, ok := b.(string)
		return ok && other == value
	case bool:
		other, ok := b.(bool)
		return ok && other == value
	}
	return false
}
func (s *server) queryShardRecords(w http.ResponseWriter, r *http.Request, runtime *shardRuntime, collection string) {
	var input struct {
		Partition string                     `json:"partitionKey"`
		Cursor    string                     `json:"cursor"`
		Limit     int                        `json:"limit"`
		Where     map[string]json.RawMessage `json:"where"`
	}
	if !strictShardJSON(w, r, &input) {
		return
	}
	if input.Limit == 0 {
		input.Limit = 25
	}
	if input.Limit < 1 || input.Limit > 100 || len(input.Partition) > 256 || len(input.Cursor) > 256 || len(input.Where) > 8 {
		fail(w, 400, "Choose limit 1–100, valid cursor/partition keys, and at most eight scalar equality filters.")
		return
	}
	filters := map[string]any{}
	for key, raw := range input.Where {
		value, e := queryScalar(raw)
		if key == "" || len(key) > 128 || e != nil {
			fail(w, 400, "Filters support top-level string, number, boolean, or null equality values.")
			return
		}
		filters[key] = value
	}
	rows, err := s.db.Query(r.Context(), "SELECT record_key FROM pollybase_shard_heads WHERE collection_id=$1 AND record_key COLLATE \"C\">$2 AND revision>0 AND NOT deleted AND ($3='' OR partition_key=$3) ORDER BY record_key COLLATE \"C\" LIMIT 257", collection, input.Cursor, input.Partition)
	if err != nil {
		fail(w, 503, "Query index unavailable.")
		return
	}
	keys := []string{}
	for rows.Next() {
		var key string
		if rows.Scan(&key) != nil {
			rows.Close()
			fail(w, 503, "Query index unavailable.")
			return
		}
		keys = append(keys, key)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		fail(w, 503, "Query index unavailable.")
		return
	}
	result := []map[string]any{}
	next := ""
	scanned := 0
	for index, key := range keys {
		if index >= 256 {
			break
		}
		record, bucket, e := runtime.get(r.Context(), collection, key)
		scanned++
		next = key
		if errors.Is(e, pgx.ErrNoRows) {
			continue
		}
		if e != nil {
			fail(w, 503, "A committed record is unavailable; the query was not returned as a successful partial result.")
			return
		}
		var document map[string]json.RawMessage
		if json.Unmarshal(record.payload, &document) != nil {
			fail(w, 503, "Invalid stored document.")
			return
		}
		matches := true
		for field, value := range filters {
			raw, ok := document[field]
			if !ok {
				matches = false
				break
			}
			actual, e := queryScalar(raw)
			if e != nil || !equalQueryScalar(value, actual) {
				matches = false
				break
			}
		}
		if matches {
			result = append(result, map[string]any{"key": key, "version": formatShardVersion(record.revision), "bucket": bucket, "document": json.RawMessage(record.payload)})
		}
		if len(result) >= input.Limit {
			break
		}
	}
	if scanned >= len(keys) {
		next = ""
	}
	respond(w, 200, map[string]any{"records": result, "nextCursor": next, "scanned": scanned, "snapshot": false})
}
