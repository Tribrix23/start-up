package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"pollybase/backend/internal/sharding"
)

const shardRemoteSchema = `SELECT pg_advisory_xact_lock(1347374169,1397244242);
CREATE SCHEMA IF NOT EXISTS pollybase_shards;
CREATE TABLE IF NOT EXISTS pollybase_shards.identity(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),storage_id uuid NOT NULL DEFAULT gen_random_uuid());
INSERT INTO pollybase_shards.identity(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS pollybase_shards.records(collection_id uuid NOT NULL,record_key text NOT NULL,bucket integer NOT NULL,revision bigint NOT NULL,payload bytea NOT NULL,digest text NOT NULL,deleted boolean NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(collection_id,record_key,revision));
CREATE INDEX IF NOT EXISTS pollybase_shards_records_bucket ON pollybase_shards.records(collection_id,bucket);`

type shardRuntime struct {
	db   *pgxpool.Pool
	open func(context.Context, string) (shardConnection, error)
}

func (s *server) shardRuntime(cid, user string) *shardRuntime {
	runtime := &shardRuntime{db: s.db}
	runtime.open = func(ctx context.Context, node string) (shardConnection, error) {
		var sealed []byte
		var adapter string
		if err := s.db.QueryRow(ctx, "SELECT credentials,adapter FROM pollybase_database_connections WHERE id=$1 AND cluster_id=$2 AND user_id=$3", node, cid, user).Scan(&sealed, &adapter); err != nil || adapter == "mongo" {
			return nil, errors.New("PostgreSQL shard unavailable")
		}
		uri, err := unsealDatabase(sealed, cid)
		if err != nil {
			return nil, errors.New("shard credentials unavailable")
		}
		cfg, err := pgx.ParseConfig(uri)
		if err != nil {
			return nil, errors.New("shard configuration unavailable")
		}
		cfg.TLSConfig, err = databaseTLSConfig(cfg.Host)
		if err != nil {
			return nil, err
		}
		cfg.RuntimeParams["synchronous_commit"] = "on"
		cfg.RuntimeParams["TimeZone"] = "UTC"
		cfg.RuntimeParams["DateStyle"] = "ISO, YMD"
		cfg.Fallbacks = nil
		cfg.DialFunc = (safeDatabaseDialer{}).DialContext
		cfg.LookupFunc = func(ctx context.Context, host string) ([]string, error) { return []string{host}, nil }
		cfg.ConnectTimeout = 5 * time.Second
		cfg.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol
		connection, err := acquireShardConnection(ctx, cid+":"+user+":"+node+":"+shardDigest(sealed), cfg)
		if err != nil {
			return nil, errors.New("could not reach a verified shard")
		}
		return connection, nil
	}
	return runtime
}
func closeShard(conn shardConnection) {
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	_ = conn.Close(ctx)
}
func shardDigest(payload []byte) string {
	sum := sha256.Sum256(payload)
	return hex.EncodeToString(sum[:])
}
func strictShardJSON(w http.ResponseWriter, r *http.Request, value any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 300*1024)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") || decoder.Decode(value) != nil || decoder.Decode(&struct{}{}) != io.EOF {
		fail(w, 400, "Invalid sharding request.")
		return false
	}
	return true
}
func uniqueNodes(nodes []string) []string {
	result := []string{}
	seen := map[string]bool{}
	for _, node := range nodes {
		if !seen[node] {
			seen[node] = true
			result = append(result, node)
		}
	}
	sort.Strings(result)
	return result
}

// enroll creates only the managed namespace. No application table is modified.
// Database identity is stored inside the physical database, catching aliases and
// two registrations of the same database. Failure-domain independence still needs
// provider-level verification; database identities alone do not prove separate hosts.
func (rt *shardRuntime) enroll(ctx context.Context, ids []string, copies int) ([]sharding.Node, error) {
	if len(ids) < 2 || len(ids) > 16 || copies < 1 || copies > 3 || copies > len(ids) || len(uniqueNodes(ids)) != len(ids) {
		return nil, errors.New("choose 2–16 different PostgreSQL databases and 1–3 copies, no more copies than databases")
	}

	for _, node := range ids {
		if !uuidPattern.MatchString(node) {
			return nil, errors.New("invalid database ID")
		}
	}
	nodes := make([]sharding.Node, len(ids))
	failures := make([]error, len(ids))
	slots := make(chan struct{}, 4)
	var wg sync.WaitGroup
	for index, node := range ids {
		index, node := index, node
		wg.Add(1)
		go func() {
			defer wg.Done()
			select {
			case slots <- struct{}{}:
				defer func() { <-slots }()
			case <-ctx.Done():
				failures[index] = ctx.Err()
				return
			}
			connection, err := rt.open(ctx, node)
			if err != nil {
				failures[index] = err
				return
			}
			defer closeShard(connection)
			if _, err = connection.Exec(ctx, shardRemoteSchema); err != nil {
				failures[index] = errors.New("shard initialization failed; the database role needs permission to create the pollybase_shards schema")
				return
			}
			var identity string
			if err = connection.QueryRow(ctx, "SELECT storage_id FROM pollybase_shards.identity WHERE singleton").Scan(&identity); err != nil {
				failures[index] = errors.New("shard initialization failed; the database role needs permission to create the pollybase_shards schema")
				return
			}
			nodes[index] = sharding.Node{ID: node, StorageID: identity, FailureDomain: identity}
		}()
	}
	wg.Wait()
	seen := map[string]bool{}
	for index, node := range nodes {
		if failures[index] != nil {
			return nil, failures[index]
		}
		if seen[node.StorageID] {
			return nil, errors.New("two connections point to the same physical database; add an independent database")
		}
		seen[node.StorageID] = true
	}

	return nodes, nil
}

func (rt *shardRuntime) create(ctx context.Context, cid, policy, name string, ids []string, copies int, fields ...string) (string, error) {
	field := "id"
	if len(fields) > 0 {
		field = fields[0]
	}
	return rt.createWithImport(ctx, cid, policy, name, ids, copies, field, nil)
}

func (rt *shardRuntime) createWithImport(ctx context.Context, cid, policy, name string, ids []string, copies int, field string, source *shardImportSpec) (string, error) {
	nodes, err := rt.enroll(ctx, ids, copies)
	if err != nil {
		return "", err
	}
	collection := id()
	manifest, err := sharding.NewPlacement(collection, 256, nodes, copies)
	if err != nil {
		return "", err
	}
	tx, err := beginShardTransaction(ctx, rt.db)
	if err != nil {
		return "", err
	}
	defer tx.Rollback(ctx)
	var lockID string
	if err = tx.QueryRow(ctx, "SELECT id FROM pollybase_clusters WHERE id=$1 FOR UPDATE", cid).Scan(&lockID); err != nil {
		return "", err
	}
	var currentGraph []byte
	var definition topologyGraph
	if err = tx.QueryRow(ctx, "SELECT graph FROM pollybase_cluster_topologies WHERE cluster_id=$1", cid).Scan(&currentGraph); err != nil || json.Unmarshal(currentGraph, &definition) != nil {
		return "", errors.New("saved sharding policy unavailable")
	}
	valid := false
	var stopped bool
	if err = tx.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM pollybase_policy_stops WHERE cluster_id=$1 AND policy_id=$2)", cid, policy).Scan(&stopped); err != nil || stopped {
		return "", errors.New("policy is stopped or stopping")
	}
	partitionConfig := sharding.PartitionConfig{Strategy: "hash"}
	for _, edge := range definition.Edges {
		if edge.ID == policy && edge.Type == "sharding" && !edge.Draft {
			actual := "id"
			if edge.Settings != nil {
				actual = edge.Settings.Key
			}
			partitionConfig = policyPartition(edge.Settings)
			valid = actual == field && partitionConfig.Validate() == nil
			connected := map[string]bool{}
			for _, node := range append([]string{edge.Source, edge.Target}, edge.Targets...) {
				connected[node] = true
			}
			for _, node := range ids {
				if !connected[node] {
					valid = false
				}
			}
			if source != nil && !connected[source.SourceID] {
				valid = false
			}
		}
	}
	if !valid {
		return "", errors.New("sharding policy changed during initialization; reload it")
	}
	var total int
	if err = tx.QueryRow(ctx, "SELECT count(*) FROM pollybase_shard_collections WHERE cluster_id=$1", cid).Scan(&total); err != nil {
		return "", err
	}
	if total >= 16 {
		return "", errors.New("this cluster has reached its live collection limit")
	}

	partitionJSON, _ := json.Marshal(partitionConfig)
	if _, err = tx.Exec(ctx, "INSERT INTO pollybase_shard_collections(id,cluster_id,policy_id,name,seed,copies,shard_key,partition_config) VALUES($1,$2,$3,$4,$7,$5,$6,$8)", collection, cid, policy, name, copies, field, collection, partitionJSON); err != nil {
		var pg *pgconn.PgError
		if errors.As(err, &pg) && pg.Code == "23505" {
			return "", errors.New("a runtime already exists for this policy or collection name")
		}
		return "", err
	}
	for _, node := range nodes {
		if _, err = tx.Exec(ctx, "INSERT INTO pollybase_shard_members(collection_id,connection_id,storage_id,failure_domain) VALUES($1,$2,$3,$4)", collection, node.ID, node.StorageID, node.FailureDomain); err != nil {
			return "", err
		}
	}
	encoded, _ := json.Marshal(manifest.Owners)
	_, err = tx.Exec(ctx, "INSERT INTO pollybase_shard_buckets(collection_id,bucket,owners) SELECT $1,ordinality-1,ARRAY(SELECT jsonb_array_elements_text(value)) FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY", collection, string(encoded))
	if err != nil {
		return "", err
	}

	if source != nil {
		if source.TableSpec != nil {
			if err = createTableUniqueRegistry(ctx, tx, collection, *source.TableSpec); err != nil {
				return "", err
			}
			raw, _ := json.Marshal(source.TableSpec)
			if _, err = tx.Exec(ctx, "UPDATE pollybase_shard_collections SET table_spec=$2 WHERE id=$1", collection, raw); err != nil {
				return "", err
			}
		}
		if _, err = tx.Exec(ctx, "INSERT INTO pollybase_shard_imports(id,collection_id,source_id,schema_name,table_name,key_column,source_oid,mode) VALUES($1,$2,$3,$4,$5,$6,$7,$8)", id(), collection, source.SourceID, source.Schema, source.Table, source.Key, source.OID, importMode(source)); err != nil {
			return "", err
		}
	}

	return collection, tx.Commit(ctx)
}

func (rt *shardRuntime) rebalance(ctx context.Context, collection string, ids []string, copies int, expected int64) error {
	cid, err := validateShardPolicyMembership(ctx, rt.db, collection, ids)
	if err != nil {
		return err
	}
	nodes, err := rt.enroll(ctx, ids, copies)
	if err != nil {
		return err
	}
	table, err := rt.tableSpec(ctx, collection)
	if err != nil {
		return err
	}
	if table != nil {
		for _, node := range ids {
			if err = rt.prepareTableMember(ctx, collection, node, *table, false); err != nil {
				return err
			}
			if err = rt.activateTableMember(ctx, collection, node, *table); err != nil {
				return err
			}
		}
	}
	tx, err := beginShardTransaction(ctx, rt.db)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var clusterLock string
	if err = tx.QueryRow(ctx, "SELECT id FROM pollybase_clusters WHERE id=$1 FOR UPDATE", cid).Scan(&clusterLock); err != nil {
		return err
	}
	if _, err = validateShardPolicyMembership(ctx, tx, collection, ids); err != nil {
		return err
	}
	var seed string
	var count int
	var generation int64
	if err = tx.QueryRow(ctx, "SELECT seed,bucket_count,generation FROM pollybase_shard_collections WHERE id=$1 FOR UPDATE", collection).Scan(&seed, &count, &generation); err != nil {
		return err
	}
	if generation != expected {
		return errors.New("shard membership changed; reload before applying another plan")
	}
	var busy bool
	if err = tx.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM pollybase_shard_buckets WHERE collection_id=$1 AND (targets IS NOT NULL OR cardinality(retired)>0)) OR EXISTS(SELECT 1 FROM pollybase_shard_heads WHERE collection_id=$1 AND table_dirty)", collection).Scan(&busy); err != nil {
		return err
	}
	if busy {
		return errors.New("finish the current rebalance and retired-copy cleanup before changing membership again")
	}
	target, err := sharding.NewPlacement(seed, count, nodes, copies)
	if err != nil {
		return err
	}
	for _, node := range nodes {
		var previous string
		e := tx.QueryRow(ctx, "SELECT storage_id FROM pollybase_shard_members WHERE collection_id=$1 AND connection_id=$2", collection, node.ID).Scan(&previous)
		if e == nil && previous != node.StorageID {
			return errors.New("database identity changed; refusing to reuse its shard ID")
		}
		if e != nil && !errors.Is(e, pgx.ErrNoRows) {
			return e
		}
		if _, err = tx.Exec(ctx, "INSERT INTO pollybase_shard_members(collection_id,connection_id,storage_id,failure_domain) VALUES($1,$2,$3,$4) ON CONFLICT(collection_id,connection_id) DO NOTHING", collection, node.ID, node.StorageID, node.FailureDomain); err != nil {
			return err
		}
	}
	encoded, _ := json.Marshal(target.Owners)
	planned, planErr := tx.Exec(ctx, "UPDATE pollybase_shard_buckets b SET targets=p.owners,cursor='',next_attempt=now(),last_error='' FROM (SELECT ordinality-1 AS bucket,ARRAY(SELECT jsonb_array_elements_text(value)) AS owners FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY) p WHERE b.collection_id=$1 AND b.bucket=p.bucket AND b.owners<>p.owners", collection, string(encoded))
	if planErr != nil {
		return planErr
	}

	if _, err = tx.Exec(ctx, "UPDATE pollybase_shard_collections SET generation=generation+1,copies=$2,rebalance_started_at=now(),rebalance_total=$3 WHERE id=$1", collection, copies, planned.RowsAffected()); err != nil {
		return err
	}
	if err = releaseUnusedShardMembers(ctx, tx, collection); err != nil {
		return err
	}

	return tx.Commit(ctx)
}

type shardHead struct {
	key, partition string
	bucket         int
	revision       int64
	deleted        bool
	digest         string
}
type shardRecord struct {
	payload  []byte
	digest   string
	deleted  bool
	revision int64
}

func (rt *shardRuntime) writeCopies(ctx context.Context, collection, key string, bucket int, record shardRecord, nodes []string) error {
	table, err := rt.tableSpec(ctx, collection)
	if err != nil {
		return err
	}
	var wg sync.WaitGroup
	var lock sync.Mutex
	var first error
	for _, node := range uniqueNodes(nodes) {
		node := node
		wg.Add(1)
		go func() {
			defer wg.Done()
			connection, err := rt.open(ctx, node)
			if err == nil {
				defer closeShard(connection)
				var tag pgconn.CommandTag
				if table != nil {
					err = rt.stageTableVersion(ctx, connection, collection, key, bucket, record, *table)
				} else {
					tag, err = connection.Exec(ctx, "INSERT INTO pollybase_shards.records AS stored(collection_id,record_key,bucket,revision,payload,digest,deleted) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(collection_id,record_key,revision) DO UPDATE SET revision=excluded.revision WHERE stored.payload=excluded.payload AND stored.digest=excluded.digest AND stored.deleted=excluded.deleted", collection, key, bucket, record.revision, record.payload, record.digest, record.deleted)
					if err == nil && tag.RowsAffected() != 1 {
						err = errors.New("immutable shard version conflict")
					}
				}
			}
			if err != nil {
				lock.Lock()
				if first == nil {
					first = errors.New("a required shard copy is unavailable; the write was not committed")
				}
				lock.Unlock()
			}
		}()
	}
	wg.Wait()
	return first
}
func (rt *shardRuntime) readCopies(ctx context.Context, collection, key string, revision int64, expected string, nodes []string) (shardRecord, error) {
	table, e := rt.tableSpec(ctx, collection)
	if e != nil {
		return shardRecord{}, e
	}
	attempt, done := context.WithTimeout(ctx, 3*time.Second)
	defer done()
	type result struct {
		record shardRecord
		valid  bool
	}
	results := make(chan result, len(nodes))
	for _, node := range uniqueNodes(nodes) {
		node := node
		go func() {
			connection, err := rt.open(attempt, node)
			if err != nil {
				results <- result{}
				return
			}
			defer closeShard(connection)
			record := shardRecord{revision: revision}
			if table != nil {
				record, err = rt.readTableVersion(attempt, connection, collection, key, revision, *table)
			} else {
				err = connection.QueryRow(attempt, "SELECT payload,digest,deleted FROM pollybase_shards.records WHERE collection_id=$1 AND record_key=$2 AND revision=$3", collection, key, revision).Scan(&record.payload, &record.digest, &record.deleted)
			}
			results <- result{record, err == nil && !record.deleted && record.digest == expected && shardDigest(record.payload) == expected}
		}()
	}
	for range uniqueNodes(nodes) {
		select {
		case value := <-results:
			if value.valid {
				return value.record, nil
			}
		case <-attempt.Done():
			return shardRecord{}, errors.New("no healthy copy contains the committed record version")
		}
	}
	return shardRecord{}, errors.New("no healthy copy contains the committed record version")
}

// commitWrite publishes a version only after all required immutable remote copies
// exist. Failed/ambiguous transactions leave invisible orphan versions, never a
// partially committed visible record. Idempotency resolves commit-response loss.
func (rt *shardRuntime) commitWrite(ctx context.Context, collection, key, partition, requestID, match string, payload []byte, deleted bool) (int64, int, error) {
	if !deleted {
		var e error
		payload, e = rt.normalizeTableRow(ctx, collection, key, partition, payload)
		if e != nil {
			return 0, 0, e
		}
	}
	tx, err := beginShardTransaction(ctx, rt.db)
	if err != nil {
		return 0, 0, err
	}
	defer tx.Rollback(ctx)
	var seed string
	var count int
	var partitionJSON []byte
	var partitionConfig sharding.PartitionConfig
	if err = tx.QueryRow(ctx, "SELECT seed,bucket_count,partition_config FROM pollybase_shard_collections WHERE id=$1 FOR SHARE", collection).Scan(&seed, &count, &partitionJSON); err != nil {
		return 0, 0, err
	}
	var relational bool
	var tableJSON []byte
	var tableDefinition shardTableSpec
	var importState string
	if err = tx.QueryRow(ctx, "SELECT c.table_spec IS NOT NULL,c.table_spec,coalesce(i.state,'') FROM pollybase_shard_collections c LEFT JOIN pollybase_shard_imports i ON i.collection_id=c.id WHERE c.id=$1", collection).Scan(&relational, &tableJSON, &importState); err != nil {
		return 0, 0, err
	}
	if relational {
		if err = json.Unmarshal(tableJSON, &tableDefinition); err != nil {
			return 0, 0, err
		}
	}
	if relational && importState != "succeeded" && ctx.Value(tableImportOperation{}) != true {
		return 0, 0, errors.New("table migration has not activated")
	}
	if err = json.Unmarshal(partitionJSON, &partitionConfig); err != nil {
		return 0, 0, err
	}
	if _, err = tx.Exec(ctx, "SELECT pg_advisory_xact_lock(hashtextextended($1,0))", collection+":"+requestID); err != nil {
		return 0, 0, err
	}
	fingerprint := shardDigest(append([]byte(key+"\x00"+partition+"\x00"+match+"\x00"+map[bool]string{true: "delete", false: "put"}[deleted]+"\x00"), payload...))
	var previous string
	var version int64
	var bucket int
	err = tx.QueryRow(ctx, "SELECT fingerprint,revision,bucket FROM pollybase_shard_requests WHERE collection_id=$1 AND request_id=$2", collection, requestID).Scan(&previous, &version, &bucket)
	if err == nil {
		if previous != fingerprint {
			return 0, 0, errors.New("idempotency key was already used with another request")
		}
		if e := tx.Rollback(ctx); e != nil {
			return 0, 0, e
		}
		if e := rt.publishTableRow(ctx, collection, key); e != nil {
			return 0, 0, errors.New("publication outcome uncertain; retry the same idempotency key")
		}
		return version, bucket, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return 0, 0, err
	}
	if len(tableDefinition.Uniques) > 0 {
		var acquired bool
		if err = tx.QueryRow(ctx, "SELECT pg_try_advisory_xact_lock(hashtextextended($1,0))", "table-unique:"+collection).Scan(&acquired); err != nil {
			return 0, 0, err
		}
		if !acquired {
			return 0, 0, errors.New("table uniqueness check busy; retry with the same idempotency key")
		}
	}
	var savedPartition string
	err = tx.QueryRow(ctx, "SELECT partition_key,bucket FROM pollybase_shard_heads WHERE collection_id=$1 AND record_key=$2", collection, key).Scan(&savedPartition, &bucket)
	if err == nil {
		if partition != "" && partition != savedPartition {
			return 0, 0, errors.New("partition keys are immutable")
		}
		partition = savedPartition
	} else if errors.Is(err, pgx.ErrNoRows) {
		if partition == "" {
			partition = key
		}
		bucket, err = partitionConfig.Bucket(seed, count, partition)
		if err != nil {
			return 0, 0, err
		}

	} else {
		return 0, 0, err
	}
	var owners, targets []string
	if err = tx.QueryRow(ctx, "SELECT owners,targets FROM pollybase_shard_buckets WHERE collection_id=$1 AND bucket=$2 FOR SHARE", collection, bucket).Scan(&owners, &targets); err != nil {
		return 0, 0, err
	}
	if _, err = tx.Exec(ctx, "INSERT INTO pollybase_shard_heads(collection_id,record_key,partition_key,bucket) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING", collection, key, partition, bucket); err != nil {
		return 0, 0, err
	}
	var current int64
	var actualBucket int
	var actualPartition string
	if err = tx.QueryRow(ctx, "SELECT revision,bucket,partition_key FROM pollybase_shard_heads WHERE collection_id=$1 AND record_key=$2 FOR UPDATE", collection, key).Scan(&current, &actualBucket, &actualPartition); err != nil {
		return 0, 0, err
	}
	if actualBucket != bucket || actualPartition != partition {
		return 0, 0, errors.New("concurrent insert chose another partition key; retry with the original key")
	}
	if match != "" && match != formatShardVersion(current) {
		return 0, 0, errors.New("record version changed; read it and retry with its current version")
	}
	if err = rt.reserveTableUniques(ctx, tx, collection, key, payload, deleted, tableDefinition); err != nil {
		return 0, 0, err
	}
	if err = tx.QueryRow(ctx, "SELECT nextval('pollybase_shard_revision')").Scan(&version); err != nil {
		return 0, 0, err
	}
	record := shardRecord{payload, shardDigest(payload), deleted, version}
	if err = rt.writeCopies(ctx, collection, key, bucket, record, append(append([]string{}, owners...), targets...)); err != nil {
		return 0, 0, err
	}
	if _, err = tx.Exec(ctx, "UPDATE pollybase_shard_heads SET revision=$3,deleted=$4,digest=$5,compacted_at=NULL,table_dirty=EXISTS(SELECT 1 FROM pollybase_shard_collections c WHERE c.id=$1 AND c.table_spec IS NOT NULL) WHERE collection_id=$1 AND record_key=$2", collection, key, version, deleted, record.digest); err != nil {
		return 0, 0, err
	}
	if _, err = tx.Exec(ctx, "INSERT INTO pollybase_shard_requests(collection_id,request_id,fingerprint,revision,bucket) VALUES($1,$2,$3,$4,$5)", collection, requestID, fingerprint, version, bucket); err != nil {
		return 0, 0, err
	}
	if err = tx.Commit(ctx); err != nil {
		return 0, 0, errors.New("commit outcome uncertain; retry with the same idempotency key")
	}
	if e := rt.publishTableRow(ctx, collection, key); e != nil {
		return 0, 0, errors.New("publication outcome uncertain; retry the same idempotency key")
	}
	return version, bucket, nil
}

func (rt *shardRuntime) get(ctx context.Context, collection, key string) (shardRecord, int, error) {
	tx, err := beginShardTransaction(ctx, rt.db)
	if err != nil {
		return shardRecord{}, 0, err
	}
	defer tx.Rollback(ctx)
	var ignored string
	if err = tx.QueryRow(ctx, "SELECT seed FROM pollybase_shard_collections WHERE id=$1 FOR SHARE", collection).Scan(&ignored); err != nil {
		return shardRecord{}, 0, err
	}
	var bucket int
	if err = tx.QueryRow(ctx, "SELECT bucket FROM pollybase_shard_heads WHERE collection_id=$1 AND record_key=$2", collection, key).Scan(&bucket); err != nil {
		return shardRecord{}, 0, err
	}
	var owners []string
	if err = tx.QueryRow(ctx, "SELECT owners FROM pollybase_shard_buckets WHERE collection_id=$1 AND bucket=$2 FOR SHARE", collection, bucket).Scan(&owners); err != nil {
		return shardRecord{}, 0, err
	}
	var record shardRecord
	if err = tx.QueryRow(ctx, "SELECT revision,deleted,digest FROM pollybase_shard_heads WHERE collection_id=$1 AND record_key=$2 FOR SHARE", collection, key).Scan(&record.revision, &record.deleted, &record.digest); err != nil {
		return record, 0, err
	}
	if record.deleted || record.revision == 0 {
		return record, bucket, pgx.ErrNoRows
	}
	result, err := rt.readCopies(ctx, collection, key, record.revision, record.digest, owners)
	return result, bucket, err
}

func canonicalShardDocument(raw json.RawMessage) ([]byte, error) {
	var value map[string]any
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	if decoder.Decode(&value) != nil || value == nil || decoder.Decode(&struct{}{}) != io.EOF {
		return nil, errors.New("document must be a JSON object")
	}
	return json.Marshal(value)
}

// Keep the public error surface free of driver details, SQL, data and credentials.
func publicShardError(err error) string {
	var pg *pgconn.PgError
	if errors.As(err, &pg) {
		return "Sharding metadata is unavailable or conflicts with an existing resource."
	}
	return "Sharding operation could not complete. Check member health and reload the runtime status."
}

func beginShardTransaction(ctx context.Context, db *pgxpool.Pool) (pgx.Tx, error) {
	tx, err := db.Begin(ctx)
	if err != nil {
		return nil, err
	}
	if _, err = tx.Exec(ctx, "SET LOCAL synchronous_commit=on; SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='30s'"); err != nil {
		_ = tx.Rollback(ctx)
		return nil, err
	}
	return tx, nil
}
