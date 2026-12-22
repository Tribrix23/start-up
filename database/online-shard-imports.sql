
ALTER TABLE pollybase_shard_imports ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'snapshot' CHECK(mode IN ('snapshot','online'));
ALTER TABLE pollybase_shard_imports ADD COLUMN IF NOT EXISTS phase text NOT NULL DEFAULT 'queued';
ALTER TABLE pollybase_shard_imports ADD COLUMN IF NOT EXISTS capture_ready boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS pollybase_online_heads (
 collection_id uuid NOT NULL REFERENCES pollybase_shard_collections(id) ON DELETE CASCADE,
 record_key text NOT NULL, source_revision bigint NOT NULL, revision bigint NOT NULL,
 PRIMARY KEY(collection_id,record_key)
);
CREATE TABLE IF NOT EXISTS pollybase_online_receipts (
 collection_id uuid NOT NULL REFERENCES pollybase_shard_collections(id) ON DELETE CASCADE,
 request_id text NOT NULL, fingerprint text NOT NULL, response jsonb NOT NULL,
 PRIMARY KEY(collection_id,request_id)
);

ALTER TABLE pollybase_shard_imports ADD COLUMN IF NOT EXISTS snapshot_complete boolean NOT NULL DEFAULT false;
ALTER TABLE pollybase_shard_imports ADD COLUMN IF NOT EXISTS cutover_requested boolean NOT NULL DEFAULT false;
