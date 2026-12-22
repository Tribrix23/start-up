package main

import (
	"context"
	"errors"
	"github.com/jackc/pgx/v5"
	"time"
)

type shardJob struct {
	collection, cluster, user, token, cursor string
	bucket                                   int
	owners, targets, retired                 []string
}

// Claim commits before any network copy. Reads and writes remain available while
// the worker copies immutable versions. Multiple workers coordinate via leases.
func (s *server) claimShardJob(ctx context.Context) (shardJob, error) {
	tx, err := beginShardTransaction(ctx, s.db)
	if err != nil {
		return shardJob{}, err
	}
	defer tx.Rollback(ctx)
	var job shardJob
	err = tx.QueryRow(ctx, `SELECT b.collection_id,c.cluster_id,k.user_id,b.bucket,b.owners,b.targets,b.cursor,b.retired FROM pollybase_shard_buckets b JOIN pollybase_shard_collections c ON c.id=b.collection_id JOIN pollybase_clusters k ON k.id=c.cluster_id WHERE `+activeShardPolicySQL+` AND b.next_attempt<=now() AND (b.lease_until IS NULL OR b.lease_until<now()) AND (b.targets IS NOT NULL OR (cardinality(b.retired)>0 AND b.retire_after<=now())) ORDER BY b.next_attempt,b.collection_id,b.bucket FOR UPDATE OF b SKIP LOCKED LIMIT 1`).Scan(&job.collection, &job.cluster, &job.user, &job.bucket, &job.owners, &job.targets, &job.cursor, &job.retired)
	if err != nil {
		return job, err
	}
	job.token = id()
	if _, err = tx.Exec(ctx, "UPDATE pollybase_shard_buckets SET lease_token=$3,lease_until=now()+interval '90 seconds' WHERE collection_id=$1 AND bucket=$2", job.collection, job.bucket, job.token); err != nil {
		return job, err
	}
	return job, tx.Commit(ctx)
}

func (rt *shardRuntime) copyShardBatch(ctx context.Context, job shardJob) error {
	activity, release, guardErr := shardActivity(ctx, rt.db, job.collection)
	if guardErr != nil {
		return guardErr
	}
	defer release()
	ctx = activity
	rows, err := rt.db.Query(ctx, "SELECT record_key,revision,digest FROM pollybase_shard_heads WHERE collection_id=$1 AND bucket=$2 AND record_key>$3 AND revision>0 AND NOT deleted ORDER BY record_key LIMIT 32", job.collection, job.bucket, job.cursor)
	if err != nil {
		return err
	}
	type head struct {
		key, digest string
		version     int64
	}
	batch := []head{}
	for rows.Next() {
		var value head
		if err = rows.Scan(&value.key, &value.version, &value.digest); err != nil {
			rows.Close()
			return err
		}
		batch = append(batch, value)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return err
	}
	if len(batch) > 0 {
		for _, head := range batch {
			record, err := rt.readCopies(ctx, job.collection, head.key, head.version, head.digest, job.owners)
			if err != nil {
				return err
			}
			if err = rt.writeCopies(ctx, job.collection, head.key, job.bucket, record, job.targets); err != nil {
				return err
			}
			// Verify byte integrity and exact committed version on every destination.
			if table, e := rt.tableSpec(ctx, job.collection); e != nil {
				return e
			} else if table != nil {
				for _, target := range job.targets {
					if e = rt.publishTableCopy(ctx, job.collection, target, head.key, head.version, false, *table); e != nil {
						return e
					}
				}
			}
			for _, target := range job.targets {
				if _, err = rt.readCopies(ctx, job.collection, head.key, head.version, head.digest, []string{target}); err != nil {
					return err
				}
			}
			tag, e := rt.db.Exec(ctx, "UPDATE pollybase_shard_buckets SET cursor=$4 WHERE collection_id=$1 AND bucket=$2 AND lease_token=$3 AND lease_until>now()", job.collection, job.bucket, job.token, head.key)
			if e != nil {
				return e
			}
			if tag.RowsAffected() != 1 {
				return errors.New("migration lease expired")
			}

		}
		tag, err := rt.db.Exec(ctx, "UPDATE pollybase_shard_buckets SET cursor=$4,lease_token=NULL,lease_until=NULL,last_error='' WHERE collection_id=$1 AND bucket=$2 AND lease_token=$3 AND lease_until>now()", job.collection, job.bucket, job.token, batch[len(batch)-1].key)
		if err != nil {
			return err
		}
		if tag.RowsAffected() != 1 {
			return errors.New("migration lease expired")
		}
		return nil
	}
	// Fence briefly. Writers hold a shared bucket lock until all old/new copies
	// exist and their control-plane version commits. Cutover waits for them.
	tx, err := beginShardTransaction(ctx, rt.db)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var ignored string
	if err = tx.QueryRow(ctx, "SELECT seed FROM pollybase_shard_collections WHERE id=$1 FOR SHARE", job.collection).Scan(&ignored); err != nil {
		return err
	}
	var owners, targets []string
	if err = tx.QueryRow(ctx, "SELECT owners,targets FROM pollybase_shard_buckets WHERE collection_id=$1 AND bucket=$2 AND lease_token=$3 AND lease_until>now() FOR UPDATE", job.collection, job.bucket, job.token).Scan(&owners, &targets); err != nil {
		return err
	}
	if len(targets) == 0 {
		return errors.New("migration target disappeared")
	}
	targetSet := map[string]bool{}
	for _, node := range targets {
		targetSet[node] = true
	}
	retired := []string{}
	for _, node := range owners {
		if !targetSet[node] {
			retired = append(retired, node)
		}
	}
	_, err = tx.Exec(ctx, "UPDATE pollybase_shard_buckets SET owners=targets,targets=NULL,cursor='',retired=$4,retire_after=now()+interval '1 hour',projection_clean=false,public_cleaned_at=NULL,lease_token=NULL,lease_until=NULL,last_error='' WHERE collection_id=$1 AND bucket=$2 AND lease_token=$3", job.collection, job.bucket, job.token, retired)
	if err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (rt *shardRuntime) cleanRetiredShard(ctx context.Context, job shardJob) error {
	activity, release, guardErr := shardActivity(ctx, rt.db, job.collection)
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
	if err = tx.QueryRow(ctx, "SELECT seed FROM pollybase_shard_collections WHERE id=$1 FOR SHARE", job.collection).Scan(&ignored); err != nil {
		return err
	}
	var owners, retired, targets []string
	if err = tx.QueryRow(ctx, "SELECT owners,retired,targets FROM pollybase_shard_buckets WHERE collection_id=$1 AND bucket=$2 AND lease_token=$3 AND lease_until>now() AND retire_after<=now() FOR SHARE", job.collection, job.bucket, job.token).Scan(&owners, &retired, &targets); err != nil {
		return err
	}
	if len(targets) > 0 {
		return errors.New("cannot clean a moving bucket")
	}
	active := map[string]bool{}
	for _, node := range owners {
		active[node] = true
	}
	for _, node := range retired {
		if active[node] {
			return errors.New("refusing to delete an active copy")
		}
		connection, err := rt.open(ctx, node)
		if err != nil {
			return err
		}
		if table, e := rt.tableSpec(ctx, job.collection); e != nil {
			err = e
		} else if table != nil {
			err = rt.cleanTableBucket(ctx, connection, job.collection, job.bucket, *table)
		} else {
			_, err = connection.Exec(ctx, "DELETE FROM pollybase_shards.records WHERE collection_id=$1 AND bucket=$2", job.collection, job.bucket)
		}
		closeShard(connection)
		if err != nil {
			return err
		}
	}
	_, err = tx.Exec(ctx, "UPDATE pollybase_shard_buckets SET retired='{}',retire_after=NULL,lease_token=NULL,lease_until=NULL,last_error='' WHERE collection_id=$1 AND bucket=$2 AND lease_token=$3", job.collection, job.bucket, job.token)
	if err != nil {
		return err
	}
	if err = releaseUnusedShardMembers(ctx, tx, job.collection); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func releaseUnusedShardMembers(ctx context.Context, tx pgx.Tx, collection string) error {
	_, err := tx.Exec(ctx, "DELETE FROM pollybase_shard_members m WHERE m.collection_id=$1 AND NOT EXISTS(SELECT 1 FROM pollybase_shard_buckets b WHERE b.collection_id=m.collection_id AND m.connection_id::text=ANY(b.owners||coalesce(b.targets,'{}'::text[])||b.retired))", collection)
	return err
}

func (s *server) runShardWorker(ctx context.Context) {
	lastProjectionCheck := time.Time{}
	timer := time.NewTimer(0)
	defer timer.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-timer.C:
		}
		step, stop := context.WithTimeout(ctx, 60*time.Second)
		if time.Since(lastProjectionCheck) > 15*time.Second {
			s.repairMissingTableProjections(step)
			lastProjectionCheck = time.Now()
		}
		s.repairTablePublication(step)
		cleaned, _ := s.cleanRetiredPublicProjection(step)
		job, err := s.claimShardJob(step)
		if errors.Is(err, pgx.ErrNoRows) {
			compact, finish := context.WithTimeout(step, 5*time.Second)
			_ = s.compactShardHistory(compact)
			finish()
		}
		if err == nil {
			runtime := s.shardRuntime(job.cluster, job.user)
			if len(job.targets) > 0 {
				err = runtime.copyShardBatch(step, job)
			} else {
				err = runtime.cleanRetiredShard(step, job)
			}
			if err != nil {
				_, _ = s.db.Exec(step, "UPDATE pollybase_shard_buckets SET lease_token=NULL,lease_until=NULL,next_attempt=now()+interval '30 seconds',last_error='Member unavailable or verification failed; ownership unchanged.' WHERE collection_id=$1 AND bucket=$2 AND lease_token=$3", job.collection, job.bucket, job.token)
			}
		}
		stop()
		delay := time.Second
		if (job.token != "" || cleaned) && (err == nil || errors.Is(err, pgx.ErrNoRows)) {
			delay = 10 * time.Millisecond
		}
		timer.Reset(delay)
	}
}
