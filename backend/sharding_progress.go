package main

import (
	"context"
	"errors"
	"github.com/jackc/pgx/v5"
)

func (s *server) tableImportPhase(ctx context.Context, job, token, phase, message string) error {
	tag, e := s.db.Exec(ctx, "UPDATE pollybase_shard_imports SET phase=$3,message=$4,updated_at=now() WHERE id=$1 AND lease_token=$2 AND state='running' AND lease_until>now()", job, token, phase, message)
	if e != nil {
		return e
	}
	if tag.RowsAffected() != 1 {
		return errors.New("table migration lease lost")
	}
	return nil
}

func loadShardImportStatus(ctx context.Context, db interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, collection string) ([]byte, error) {
	var raw []byte
	e := db.QueryRow(ctx, `WITH progress AS (
 SELECT i.*,CASE WHEN c.table_spec IS NOT NULL THEN (SELECT count(*) FROM pollybase_shard_heads h WHERE h.collection_id=c.id AND h.revision>0 AND NOT h.deleted) ELSE i.imported END AS processed,
 extract(epoch FROM (clock_timestamp()-i.copy_started_at)) AS elapsed,
 CASE WHEN i.state='succeeded' THEN 'managed' WHEN i.state='running' AND i.phase='queued' THEN CASE WHEN i.imported>0 THEN 'copying' ELSE 'preparing' END ELSE i.phase END AS actual_phase
 FROM pollybase_shard_imports i JOIN pollybase_shard_collections c ON c.id=i.collection_id WHERE i.collection_id=$1)
 SELECT coalesce((SELECT jsonb_build_object('id',id,'state',state,'mode',mode,'phase',actual_phase,'captureReady',capture_ready,'cutoverRequested',cutover_requested,'snapshotComplete',snapshot_complete,'currentOwner',CASE WHEN state='succeeded' THEN 'managed' ELSE 'source' END,'imported',processed,'totalRows',coalesce(total_rows,CASE WHEN state='succeeded' THEN processed ELSE NULL END),'etaSeconds',CASE WHEN state='running' AND actual_phase='copying' AND total_rows>processed AND processed-copy_start_rows>=3 AND elapsed>=3 THEN ceil((total_rows-processed)*elapsed/(processed-copy_start_rows))::bigint ELSE NULL END,'message',message,'schema',schema_name,'table',table_name,'snapshotAt',snapshot_at,'updatedAt',updated_at,'createdAt',created_at) FROM progress),'null'::jsonb)`, collection).Scan(&raw)
	return raw, e
}
