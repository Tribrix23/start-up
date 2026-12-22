CREATE TABLE IF NOT EXISTS pollybase_shard_imports (
 id uuid PRIMARY KEY, collection_id uuid NOT NULL UNIQUE REFERENCES pollybase_shard_collections(id) ON DELETE CASCADE,
 source_id uuid REFERENCES pollybase_database_connections(id) ON DELETE SET NULL,
 schema_name text NOT NULL, table_name text NOT NULL, key_column text NOT NULL, source_oid bigint NOT NULL,
 state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','running','succeeded','failed','needs_review')),
 imported bigint NOT NULL DEFAULT 0, snapshot_at timestamptz, message text NOT NULL DEFAULT '',
 lease_token uuid, lease_until timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION pollybase_guard_import_source_disconnect() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM pollybase_shard_imports WHERE source_id=OLD.id AND (state IN ('queued','running','needs_review') OR (mode='online' AND state<>'succeeded'))) THEN
  RAISE EXCEPTION 'Connection is an unfinished snapshot import source' USING ERRCODE='23503';
 END IF;
 RETURN OLD;
END;$$;
DROP TRIGGER IF EXISTS shard_import_source_guard ON pollybase_database_connections;
CREATE TRIGGER shard_import_source_guard BEFORE DELETE ON pollybase_database_connections FOR EACH ROW EXECUTE FUNCTION pollybase_guard_import_source_disconnect();

ALTER TABLE pollybase_shard_imports ADD COLUMN IF NOT EXISTS table_cursor text NOT NULL DEFAULT '';
