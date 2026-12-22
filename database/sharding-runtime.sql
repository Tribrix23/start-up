CREATE SEQUENCE IF NOT EXISTS pollybase_shard_revision;
CREATE TABLE IF NOT EXISTS pollybase_shard_collections (
 id uuid PRIMARY KEY, cluster_id uuid NOT NULL REFERENCES pollybase_clusters(id) ON DELETE RESTRICT,
 policy_id uuid NOT NULL, name text NOT NULL, seed text NOT NULL, bucket_count integer NOT NULL DEFAULT 256,
 shard_key text NOT NULL DEFAULT 'id', copies integer NOT NULL CHECK(copies BETWEEN 1 AND 3), generation bigint NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(cluster_id,policy_id), UNIQUE(cluster_id,name)
);
ALTER TABLE pollybase_shard_collections ADD COLUMN IF NOT EXISTS partition_config jsonb NOT NULL DEFAULT '{"strategy":"hash"}'::jsonb;
CREATE TABLE IF NOT EXISTS pollybase_shard_members (
 collection_id uuid NOT NULL REFERENCES pollybase_shard_collections(id) ON DELETE CASCADE,
 connection_id uuid NOT NULL REFERENCES pollybase_database_connections(id) ON DELETE RESTRICT,
 storage_id text NOT NULL, failure_domain text NOT NULL,
 PRIMARY KEY(collection_id,connection_id), UNIQUE(collection_id,storage_id)
);
CREATE TABLE IF NOT EXISTS pollybase_shard_buckets (
 collection_id uuid NOT NULL REFERENCES pollybase_shard_collections(id) ON DELETE CASCADE,
 bucket integer NOT NULL, owners text[] NOT NULL, targets text[], cursor text NOT NULL DEFAULT '',
 lease_token uuid, lease_until timestamptz, next_attempt timestamptz NOT NULL DEFAULT now(),
 retired text[] NOT NULL DEFAULT '{}', retire_after timestamptz, last_error text NOT NULL DEFAULT '',
 PRIMARY KEY(collection_id,bucket)
);
CREATE TABLE IF NOT EXISTS pollybase_shard_heads (
 collection_id uuid NOT NULL REFERENCES pollybase_shard_collections(id) ON DELETE CASCADE,
 record_key text NOT NULL, partition_key text NOT NULL, bucket integer NOT NULL,
 revision bigint NOT NULL DEFAULT 0, deleted boolean NOT NULL DEFAULT false, digest text NOT NULL DEFAULT '',
 PRIMARY KEY(collection_id,record_key), FOREIGN KEY(collection_id,bucket) REFERENCES pollybase_shard_buckets(collection_id,bucket)
);
CREATE INDEX IF NOT EXISTS pollybase_shard_heads_bucket ON pollybase_shard_heads(collection_id,bucket,record_key);
CREATE INDEX IF NOT EXISTS pollybase_shard_heads_partition ON pollybase_shard_heads(collection_id,partition_key,record_key);
CREATE TABLE IF NOT EXISTS pollybase_shard_requests (
 collection_id uuid NOT NULL REFERENCES pollybase_shard_collections(id) ON DELETE CASCADE,
 request_id text NOT NULL, fingerprint text NOT NULL, revision bigint NOT NULL, bucket integer NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(collection_id,request_id)
);
ALTER TABLE pollybase_shard_heads ADD COLUMN IF NOT EXISTS compacted_at timestamptz;
CREATE INDEX IF NOT EXISTS pollybase_shard_compaction_queue ON pollybase_shard_heads(compacted_at) WHERE revision>0;
CREATE INDEX IF NOT EXISTS pollybase_shard_member_connection ON pollybase_shard_members(connection_id);
CREATE INDEX IF NOT EXISTS pollybase_shard_copy_queue ON pollybase_shard_buckets(next_attempt) WHERE targets IS NOT NULL;
CREATE INDEX IF NOT EXISTS pollybase_shard_retire_queue ON pollybase_shard_buckets(retire_after) WHERE cardinality(retired)>0;
ALTER TABLE pollybase_shard_collections ADD COLUMN IF NOT EXISTS shard_key text NOT NULL DEFAULT 'id';

ALTER TABLE pollybase_shard_collections DROP CONSTRAINT IF EXISTS pollybase_shard_collections_cluster_id_policy_id_key;

ALTER TABLE pollybase_shard_buckets ADD COLUMN IF NOT EXISTS projection_clean boolean NOT NULL DEFAULT false;
ALTER TABLE pollybase_shard_buckets ADD COLUMN IF NOT EXISTS public_cleaned_at timestamptz;
ALTER TABLE pollybase_shard_collections ADD COLUMN IF NOT EXISTS rebalance_started_at timestamptz;
ALTER TABLE pollybase_shard_collections ADD COLUMN IF NOT EXISTS rebalance_total integer NOT NULL DEFAULT 0;
