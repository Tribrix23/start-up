CREATE TABLE IF NOT EXISTS pollybase_cluster_topologies(
 cluster_id uuid PRIMARY KEY REFERENCES pollybase_clusters(id) ON DELETE CASCADE,
 revision bigint NOT NULL DEFAULT 0,
 graph jsonb NOT NULL DEFAULT '{"positions":{},"edges":[]}',
 updated_at timestamptz NOT NULL DEFAULT now()
);
