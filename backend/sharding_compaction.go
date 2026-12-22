package main

import (
	"context"
	"github.com/jackc/pgx/v5"
)

// Reclaim superseded versions only while holding the same metadata locks as
// writers. A 24-hour grace also leaves bounded-duration copy attempts time to
// finish; a worker that loses an old version retries from the committed catalog.
// Orphans for never-committed keys require separate operator reconciliation.
func (s *server) compactShardHistory(ctx context.Context) error {
	var collection, cluster, user, key string
	var bucket int
	err := s.db.QueryRow(ctx, `SELECT h.collection_id,c.cluster_id,k.user_id,h.record_key,h.bucket FROM pollybase_shard_heads h JOIN pollybase_shard_collections c ON c.id=h.collection_id JOIN pollybase_clusters k ON k.id=c.cluster_id WHERE `+activeShardPolicySQL+` AND h.revision>0 AND (h.compacted_at IS NULL OR h.compacted_at<now()-interval '1 hour') ORDER BY h.compacted_at NULLS FIRST LIMIT 1`).Scan(&collection, &cluster, &user, &key, &bucket)
	if err != nil {
		return err
	}
	runtime := s.shardRuntime(cluster, user)
	return runtime.compactKey(ctx, collection, key, bucket)
}
func (rt *shardRuntime) compactKey(ctx context.Context, collection, key string, bucket int) error {
	activity, release, guardErr := shardActivity(ctx, rt.db, collection)
	if guardErr != nil {
		return guardErr
	}
	defer release()
	ctx = activity
	tx, err := beginShardTransaction(ctx, rt.db)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var ignored string
	if err = tx.QueryRow(ctx, "SELECT seed FROM pollybase_shard_collections WHERE id=$1 FOR SHARE", collection).Scan(&ignored); err != nil {
		return err
	}
	var owners, targets []string
	if err = tx.QueryRow(ctx, "SELECT owners,targets FROM pollybase_shard_buckets WHERE collection_id=$1 AND bucket=$2 FOR SHARE", collection, bucket).Scan(&owners, &targets); err != nil {
		return err
	}
	var revision int64
	if err = tx.QueryRow(ctx, "SELECT revision FROM pollybase_shard_heads WHERE collection_id=$1 AND record_key=$2 FOR UPDATE SKIP LOCKED", collection, key).Scan(&revision); err != nil {
		return err
	}
	if revision == 0 {
		return pgx.ErrNoRows
	}
	for _, node := range uniqueNodes(append(owners, targets...)) {
		conn, e := rt.open(ctx, node)
		if e != nil {
			return e
		}
		if table, err := rt.tableSpec(ctx, collection); err != nil {
			e = err
		} else if table != nil {
			_, e = conn.Exec(ctx, "DELETE FROM "+tableQualified(collection, "h_")+" WHERE _pb_key=$1 AND _pb_revision<>$2 AND _pb_created_at<now()-interval '24 hours'", key, revision)
		} else {
			_, e = conn.Exec(ctx, "DELETE FROM pollybase_shards.records WHERE collection_id=$1 AND record_key=$2 AND revision<>$3 AND created_at<now()-interval '24 hours'", collection, key, revision)
		}
		closeShard(conn)
		if e != nil {
			return e
		}
	}
	if _, err = tx.Exec(ctx, "UPDATE pollybase_shard_heads SET compacted_at=now() WHERE collection_id=$1 AND record_key=$2", collection, key); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
