CREATE TABLE IF NOT EXISTS pollybase_native_sql_jobs (
 id uuid PRIMARY KEY, cluster_id uuid NOT NULL REFERENCES pollybase_clusters(id) ON DELETE CASCADE,
 connection_id uuid REFERENCES pollybase_database_connections(id) ON DELETE SET NULL,
 schema_name text NOT NULL, table_name text NOT NULL, distribution_column text NOT NULL,
 shard_count integer NOT NULL, plan_fingerprint text NOT NULL,
 state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','running','succeeded','failed','needs_review')),
 lease_token uuid, lease_until timestamptz, message text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS pollybase_native_sql_job_active ON pollybase_native_sql_jobs(connection_id) WHERE state IN ('queued','running','needs_review');

CREATE OR REPLACE FUNCTION pollybase_guard_native_sql_disconnect() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM pollybase_native_sql_jobs WHERE connection_id=OLD.id AND state IN ('queued','running','needs_review')) THEN
  RAISE EXCEPTION 'Connection has an active native SQL operation' USING ERRCODE='23503';
 END IF;
 RETURN OLD;
END;$$;
DROP TRIGGER IF EXISTS native_sql_disconnect_guard ON pollybase_database_connections;
CREATE TRIGGER native_sql_disconnect_guard BEFORE DELETE ON pollybase_database_connections FOR EACH ROW EXECUTE FUNCTION pollybase_guard_native_sql_disconnect();
