export const clusterSchemaSql = `
CREATE TABLE IF NOT EXISTS pollybase_clusters (
 id uuid PRIMARY KEY,
 user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,
 name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 63),
 plan text NOT NULL CHECK (plan IN ('Developer','Pro','Business Basic','Business Pro','Enterprise')),
 plan_status text NOT NULL DEFAULT 'requested' CHECK (plan_status IN ('active','requested')),
 password_hash text NOT NULL,
 topology text NOT NULL,
 audience text NOT NULL,
 use_case text NOT NULL DEFAULT '',
 provider text NOT NULL DEFAULT '',
 blueprint text,
 status text NOT NULL DEFAULT 'configured',
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE pollybase_clusters ADD COLUMN IF NOT EXISTS endpoint_ref text GENERATED ALWAYS AS ('pb-' || replace(id::text,'-','')) STORED;
CREATE UNIQUE INDEX IF NOT EXISTS pollybase_cluster_endpoint_ref_idx ON pollybase_clusters(endpoint_ref);
CREATE UNIQUE INDEX IF NOT EXISTS pollybase_clusters_owner_name_idx ON pollybase_clusters(user_id, lower(name));
CREATE INDEX IF NOT EXISTS pollybase_clusters_owner_created_idx ON pollybase_clusters(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS pollybase_cluster_nodes (
 id uuid PRIMARY KEY,
 cluster_id uuid NOT NULL REFERENCES pollybase_clusters(id) ON DELETE CASCADE,
 position integer NOT NULL,
 name text NOT NULL,
 UNIQUE(cluster_id, position)
);
CREATE TABLE IF NOT EXISTS pollybase_cli_connections (
 id uuid PRIMARY KEY,
 cluster_id uuid NOT NULL REFERENCES pollybase_clusters(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,
 client_name text NOT NULL,
 connected_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pollybase_cli_connections_cluster_idx ON pollybase_cli_connections(cluster_id, connected_at DESC);
`;
