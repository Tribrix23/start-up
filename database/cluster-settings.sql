
ALTER TABLE pollybase_clusters ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';
ALTER TABLE pollybase_clusters ADD COLUMN IF NOT EXISTS region text NOT NULL DEFAULT 'us-east-1';
ALTER TABLE pollybase_clusters ADD COLUMN IF NOT EXISTS maintenance text NOT NULL DEFAULT 'sunday';
CREATE TABLE IF NOT EXISTS pollybase_cluster_security(cluster_id uuid PRIMARY KEY REFERENCES pollybase_clusters(id) ON DELETE CASCADE,require_tls boolean NOT NULL DEFAULT true CHECK(require_tls),verify_certificates boolean NOT NULL DEFAULT true CHECK(verify_certificates),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS pollybase_cluster_cidr_rules(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),cluster_id uuid NOT NULL REFERENCES pollybase_clusters(id) ON DELETE CASCADE,network cidr NOT NULL,description text NOT NULL DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(cluster_id,network));
