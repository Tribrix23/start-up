package main

import (
	"context"
	"encoding/json"
	"errors"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"net/http"
	"sync"
	"time"
)

// Reads physical member storage on demand. Local counts include retained copies
// and uncommitted versions; they are deliberately separate from the routing index.
func (s *server) shardPlacement(w http.ResponseWriter, r *http.Request, rt *shardRuntime, collection string) {
	inspection, done := context.WithTimeout(r.Context(), 15*time.Second)
	defer done()
	table, tableErr := rt.tableSpec(inspection, collection)
	if tableErr != nil {
		fail(w, 503, "Could not inspect table configuration.")
		return
	}
	physical := "pollybase_shards.records"
	if table != nil {
		physical = table.Schema + "." + table.Table
	}
	rows, err := s.db.Query(r.Context(), `SELECT d.id,d.name,d.adapter,(SELECT count(*) FROM pollybase_shard_heads h JOIN pollybase_shard_buckets b USING(collection_id,bucket) WHERE h.collection_id=$1 AND h.revision>0 AND NOT h.deleted AND d.id::text=ANY(b.owners)) FROM pollybase_shard_members m JOIN pollybase_database_connections d ON d.id=m.connection_id WHERE m.collection_id=$1 ORDER BY d.name`, collection)
	if err != nil {
		fail(w, 503, "Could not read shard membership.")
		return
	}
	type member struct {
		ID            string          `json:"id"`
		Name          string          `json:"name"`
		Adapter       string          `json:"adapter"`
		RoutedRecords int64           `json:"routedRecords"`
		Table         string          `json:"table"`
		TargetTable   string          `json:"targetTable,omitempty"`
		Status        string          `json:"status"`
		Storage       json.RawMessage `json:"storage"`
	}
	members := []member{}
	for rows.Next() {
		var item member
		if rows.Scan(&item.ID, &item.Name, &item.Adapter, &item.RoutedRecords) != nil {
			rows.Close()
			fail(w, 503, "Could not read shard membership.")
			return
		}
		item.Table = physical
		if table != nil {
			item.TargetTable = physical
		}
		item.Status = "unavailable"
		item.Storage = json.RawMessage("null")
		members = append(members, item)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		fail(w, 503, "Could not read shard membership.")
		return
	}
	var wg sync.WaitGroup
	slots := make(chan struct{}, 4)
	for i := range members {
		wg.Add(1)
		go func(index int) {
			defer wg.Done()
			select {
			case slots <- struct{}{}:
				defer func() { <-slots }()
			case <-inspection.Done():
				return
			}
			ctx, cancel := context.WithTimeout(inspection, 7*time.Second)
			defer cancel()
			conn, e := rt.open(ctx, members[index].ID)
			if e != nil {
				return
			}
			defer closeShard(conn)
			if table != nil {
				raw, e := rt.inspectTableStorage(ctx, conn, collection, *table)
				if e == nil {
					var meta struct {
						PublicReady   bool   `json:"publicReady"`
						PhysicalTable string `json:"physicalTable"`
					}
					if json.Unmarshal(raw, &meta) != nil {
						return
					}
					members[index].Status = "staging"
					if meta.PublicReady {
						members[index].Status = "connected"
					}
					members[index].Table = meta.PhysicalTable
					members[index].Storage = raw
				} else {
					if errors.Is(e, errPublishedTableMissing) {
						members[index].Status = "missing"
						return
					}
					var pg *pgconn.PgError
					if errors.Is(e, pgx.ErrNoRows) || (errors.As(e, &pg) && pg.Code == "42P01") {
						members[index].Status = "preparing"
					}
				}
				return
			}
			var exists bool
			if conn.QueryRow(ctx, "SELECT to_regclass('pollybase_shards.records') IS NOT NULL").Scan(&exists) != nil {
				return
			}
			if !exists {
				members[index].Status = "missing"
				return
			}
			var raw []byte
			e = conn.QueryRow(ctx, `WITH latest AS MATERIALIZED (SELECT DISTINCT ON(record_key) record_key,revision,bucket,payload,deleted FROM pollybase_shards.records WHERE collection_id=$1 ORDER BY record_key,revision DESC)
 SELECT jsonb_build_object('database',current_database(),'records',(SELECT count(*) FROM latest WHERE NOT deleted),'versions',(SELECT count(*) FROM pollybase_shards.records WHERE collection_id=$1),'samples',coalesce((SELECT jsonb_agg(x) FROM (SELECT record_key AS key,revision::text AS version,bucket,convert_from(payload,'UTF8')::jsonb AS document FROM latest WHERE NOT deleted ORDER BY record_key LIMIT 5)x),'[]'::jsonb))`, collection).Scan(&raw)
			if e == nil {
				members[index].Status = "connected"
				members[index].Storage = raw
			}
		}(i)
	}
	wg.Wait()
	respond(w, 200, map[string]any{"members": members, "checkedAt": time.Now().UTC().Format(time.RFC3339), "table": physical})
}
