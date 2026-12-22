package main

import (
	"context"
	"encoding/json"
	"errors"
	"github.com/jackc/pgx/v5"
	"time"
)

// Once verified targets own the bucket, remove retired public projections
// without waiting an hour. Old reads use retained immutable history instead.
func (s *server) cleanRetiredPublicProjection(ctx context.Context) (cleaned bool, resultErr error) {
	var collection, cid, user string
	var bucket int
	var raw []byte
	e := s.db.QueryRow(ctx, "SELECT b.collection_id,c.cluster_id,k.user_id,b.bucket,c.table_spec FROM pollybase_shard_buckets b JOIN pollybase_shard_collections c ON c.id=b.collection_id JOIN pollybase_clusters k ON k.id=c.cluster_id WHERE c.table_spec IS NOT NULL AND b.targets IS NULL AND cardinality(b.retired)>0 AND NOT b.projection_clean AND b.next_attempt<=now() AND (b.lease_until IS NULL OR b.lease_until<now()) AND "+activeShardPolicySQL+" ORDER BY b.next_attempt,b.bucket LIMIT 1").Scan(&collection, &cid, &user, &bucket, &raw)
	if errors.Is(e, pgx.ErrNoRows) {
		return false, nil
	}
	if e != nil {
		return false, e
	}
	defer func() {
		if resultErr == nil {
			return
		}
		cleanup, stop := context.WithTimeout(context.Background(), 3*time.Second)
		defer stop()
		_, _ = s.db.Exec(cleanup, "UPDATE pollybase_shard_buckets SET next_attempt=now()+interval '30 seconds',last_error='Retired public rows could not be cleaned; retrying without changing current owners.' WHERE collection_id=$1 AND bucket=$2 AND NOT projection_clean", collection, bucket)
	}()
	operation, release, e := shardActivity(ctx, s.db, collection)
	if e != nil {
		return false, e
	}
	defer release()
	ctx = operation
	tx, e := beginShardTransaction(ctx, s.db)
	if e != nil {
		return false, e
	}
	defer tx.Rollback(ctx)
	var owners, retired []string
	e = tx.QueryRow(ctx, "SELECT owners,retired FROM pollybase_shard_buckets WHERE collection_id=$1 AND bucket=$2 AND targets IS NULL AND cardinality(retired)>0 AND NOT projection_clean AND (lease_until IS NULL OR lease_until<now()) FOR UPDATE SKIP LOCKED", collection, bucket).Scan(&owners, &retired)
	if errors.Is(e, pgx.ErrNoRows) {
		return false, nil
	}
	if e != nil {
		return false, e
	}
	var spec shardTableSpec
	if e = json.Unmarshal(raw, &spec); e != nil {
		return false, e
	}
	active := map[string]bool{}
	for _, node := range owners {
		active[node] = true
	}
	rt := s.shardRuntime(cid, user)
	for _, node := range retired {
		if active[node] {
			return false, errors.New("refusing to remove an active public copy")
		}
		conn, err := rt.open(ctx, node)
		if err != nil {
			return false, err
		}
		err = rt.cleanTableBucketStorage(ctx, conn, collection, bucket, spec, true)
		closeShard(conn)
		if err != nil {
			return false, err
		}
	}
	if _, e = tx.Exec(ctx, "UPDATE pollybase_shard_buckets SET projection_clean=true,public_cleaned_at=now() WHERE collection_id=$1 AND bucket=$2", collection, bucket); e != nil {
		return false, e
	}
	return true, tx.Commit(ctx)
}
