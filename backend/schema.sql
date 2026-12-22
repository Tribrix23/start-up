-- Pollybase authentication and onboarding schema. Safe to re-run.

CREATE TABLE IF NOT EXISTS pollybase_users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash text NOT NULL,
  email_verified_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS pollybase_profiles (
  user_id uuid PRIMARY KEY REFERENCES pollybase_users(id) ON DELETE CASCADE,
  first_name text NOT NULL CHECK (length(first_name) BETWEEN 1 AND 100),
  last_name text NOT NULL CHECK (length(last_name) BETWEEN 1 AND 100),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pollybase_profiles_first_name_idx ON pollybase_profiles(first_name);
CREATE INDEX IF NOT EXISTS pollybase_profiles_last_name_idx ON pollybase_profiles(last_name);
CREATE TABLE IF NOT EXISTS pollybase_sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pollybase_sessions_user_idx ON pollybase_sessions(user_id);
CREATE INDEX IF NOT EXISTS pollybase_sessions_expiry_idx ON pollybase_sessions(expires_at);
CREATE TABLE IF NOT EXISTS pollybase_onboarding_goals (
  user_id uuid PRIMARY KEY REFERENCES pollybase_users(id) ON DELETE CASCADE,
  choice text CHECK (choice IN ('scaling','consolidating','failover','migrating','latency','backups','evaluating','other')),
  detail text CHECK (length(detail) <= 500),
  skipped boolean NOT NULL DEFAULT false,
  answered_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((skipped AND choice IS NULL) OR (NOT skipped AND choice IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS pollybase_onboarding_sources (
  user_id uuid PRIMARY KEY REFERENCES pollybase_users(id) ON DELETE CASCADE,
  choice text CHECK (choice IN ('search','github','social','youtube','colleague','blog','podcast','other')),
  detail text CHECK (length(detail) <= 500),
  skipped boolean NOT NULL DEFAULT false,
  answered_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((skipped AND choice IS NULL) OR (NOT skipped AND choice IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS pollybase_login_limits (
  id text PRIMARY KEY,
  window_started timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS pollybase_user_plans (
  user_id uuid PRIMARY KEY REFERENCES pollybase_users(id) ON DELETE CASCADE,
  plan text NOT NULL CHECK (plan = 'developer'),
  billing text NOT NULL CHECK (billing IN ('monthly','annual')),
  selected_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS pollybase_email_challenges (
  id text PRIMARY KEY, email text NOT NULL, first_name text NOT NULL,
  code_hash text NOT NULL, expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0, sent boolean NOT NULL DEFAULT false,
  verified_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS pollybase_email_send_limits (
  id text PRIMARY KEY, window_started timestamptz NOT NULL,
  last_sent timestamptz NOT NULL, sends integer NOT NULL
);
ALTER TABLE pollybase_email_challenges ADD COLUMN IF NOT EXISTS last_name text;
ALTER TABLE pollybase_email_challenges ADD COLUMN IF NOT EXISTS password_hash text;
ALTER TABLE pollybase_email_challenges ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES pollybase_users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS pollybase_challenges_expiry_idx ON pollybase_email_challenges(expires_at);
CREATE TABLE IF NOT EXISTS pollybase_password_resets (
  id text PRIMARY KEY,
  user_id uuid REFERENCES pollybase_users(id) ON DELETE CASCADE,
  email text NOT NULL,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  sent boolean NOT NULL DEFAULT false,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pollybase_password_resets_user_idx ON pollybase_password_resets(user_id);
CREATE INDEX IF NOT EXISTS pollybase_password_resets_expiry_idx ON pollybase_password_resets(expires_at);

ALTER TABLE pollybase_profiles ADD COLUMN IF NOT EXISTS username text NOT NULL DEFAULT '';
ALTER TABLE pollybase_sessions ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}';
CREATE TABLE IF NOT EXISTS pollybase_account_preferences(user_id uuid PRIMARY KEY REFERENCES pollybase_users(id) ON DELETE CASCADE, settings jsonb NOT NULL DEFAULT '{}',updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS pollybase_login_events(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,metadata jsonb NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS pollybase_login_events_user_date_idx ON pollybase_login_events(user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS pollybase_mfa(user_id uuid PRIMARY KEY REFERENCES pollybase_users(id) ON DELETE CASCADE,secret text, pending_secret text,pending_until timestamptz,enabled boolean NOT NULL DEFAULT false,last_step bigint NOT NULL DEFAULT -1,require_destructive boolean NOT NULL DEFAULT false);
CREATE TABLE IF NOT EXISTS pollybase_recovery_codes(user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,code_hash text NOT NULL,PRIMARY KEY(user_id,code_hash));
CREATE TABLE IF NOT EXISTS pollybase_passkeys(id text PRIMARY KEY,user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,public_key bytea NOT NULL,counter bigint NOT NULL,transports jsonb NOT NULL DEFAULT '[]',created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS pollybase_passkeys_user_idx ON pollybase_passkeys(user_id);
CREATE TABLE IF NOT EXISTS pollybase_security_challenges(id text PRIMARY KEY,user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,purpose text NOT NULL,challenge text,session_hash text,attempts integer NOT NULL DEFAULT 0,expires_at timestamptz NOT NULL DEFAULT now()+interval '5 minutes');
CREATE INDEX IF NOT EXISTS pollybase_security_challenges_expiry_idx ON pollybase_security_challenges(expires_at);
ALTER TABLE pollybase_sessions ADD COLUMN IF NOT EXISTS mfa_verified_at timestamptz;

ALTER TABLE pollybase_mfa ADD COLUMN IF NOT EXISTS email_enabled boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS pollybase_mfa_email_codes(id text PRIMARY KEY,user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,binding text NOT NULL,purpose text NOT NULL,code_hash text NOT NULL,attempts integer NOT NULL DEFAULT 0,sent boolean NOT NULL DEFAULT false,expires_at timestamptz NOT NULL DEFAULT now()+interval '5 minutes');
CREATE INDEX IF NOT EXISTS pollybase_mfa_email_expiry_idx ON pollybase_mfa_email_codes(expires_at);

ALTER TABLE pollybase_sessions ADD COLUMN IF NOT EXISTS id uuid NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX IF NOT EXISTS pollybase_sessions_id_idx ON pollybase_sessions(id);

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

CREATE TABLE IF NOT EXISTS pollybase_access_tokens (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,
 name text NOT NULL, prefix text NOT NULL, token_hash text NOT NULL UNIQUE, scopes text[] NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz, last_used_at timestamptz, revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS pollybase_access_tokens_owner_idx ON pollybase_access_tokens(user_id);

CREATE TABLE IF NOT EXISTS pollybase_notification_settings(user_id uuid PRIMARY KEY REFERENCES pollybase_users(id) ON DELETE CASCADE, settings jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS pollybase_billing_profiles(user_id uuid PRIMARY KEY REFERENCES pollybase_users(id) ON DELETE CASCADE, details jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS pollybase_subscriptions(user_id uuid PRIMARY KEY REFERENCES pollybase_users(id) ON DELETE CASCADE, plan text NOT NULL DEFAULT 'Developer', status text NOT NULL DEFAULT 'active', monthly_cents integer NOT NULL DEFAULT 0 CHECK(monthly_cents>=0), database_limit integer NOT NULL DEFAULT 2, topology_limit integer NOT NULL DEFAULT 1, seat_limit integer NOT NULL DEFAULT 1, database_count integer NOT NULL DEFAULT 0, seats_used integer NOT NULL DEFAULT 1, provider_customer_id text, provider_subscription_id text UNIQUE, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS pollybase_payment_methods(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE, provider text NOT NULL, provider_method_id text NOT NULL UNIQUE, method_type text NOT NULL CHECK(method_type IN ('card','paypal','gcash','gpay')), display_label text NOT NULL, is_default boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS pollybase_default_payment_idx ON pollybase_payment_methods(user_id) WHERE is_default;
CREATE TABLE IF NOT EXISTS pollybase_payment_setups(user_id uuid PRIMARY KEY REFERENCES pollybase_users(id) ON DELETE CASCADE, method_type text NOT NULL, business_details jsonb NOT NULL, status text NOT NULL DEFAULT 'pending_provider', updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS pollybase_invoices(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE, provider_invoice_id text UNIQUE NOT NULL, invoice_number text NOT NULL, issued_at timestamptz NOT NULL, amount_cents bigint NOT NULL CHECK(amount_cents>=0), currency text NOT NULL, status text NOT NULL CHECK(status IN ('draft','open','paid','void','uncollectible')), created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS pollybase_invoices_owner_idx ON pollybase_invoices(user_id,issued_at DESC);

ALTER TABLE pollybase_subscriptions ADD COLUMN IF NOT EXISTS database_count integer NOT NULL DEFAULT 0;
ALTER TABLE pollybase_subscriptions ADD COLUMN IF NOT EXISTS seats_used integer NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS pollybase_account_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,category text NOT NULL,event text NOT NULL,source text NOT NULL DEFAULT 'Account',status text NOT NULL DEFAULT 'Success',created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS pollybase_account_events_owner_idx ON pollybase_account_events(user_id,created_at DESC);
CREATE OR REPLACE FUNCTION pollybase_capture_account_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE owner_id uuid; category_name text; event_label text;
BEGIN
 IF TG_OP='DELETE' THEN owner_id:=OLD.user_id; ELSE owner_id:=NEW.user_id; END IF;
 IF NOT EXISTS(SELECT 1 FROM pollybase_users WHERE id=owner_id) THEN RETURN NULL; END IF;
 IF TG_OP='UPDATE' THEN
  IF TG_TABLE_NAME='pollybase_access_tokens' THEN IF OLD.revoked_at IS NOT DISTINCT FROM NEW.revoked_at THEN RETURN NULL; END IF;
  ELSIF (to_jsonb(OLD)-'updated_at') IS NOT DISTINCT FROM (to_jsonb(NEW)-'updated_at') THEN RETURN NULL; END IF;
 END IF;
 category_name:=CASE WHEN TG_TABLE_NAME='pollybase_clusters' THEN 'Clusters' WHEN TG_TABLE_NAME='pollybase_access_tokens' THEN 'Access tokens' ELSE 'Account' END;
 event_label:=CASE TG_TABLE_NAME WHEN 'pollybase_clusters' THEN 'Cluster' WHEN 'pollybase_access_tokens' THEN 'Access token' WHEN 'pollybase_profiles' THEN 'Profile' WHEN 'pollybase_account_preferences' THEN 'Preferences' WHEN 'pollybase_notification_settings' THEN 'Notification settings' ELSE 'Billing details' END;
 event_label:=event_label||CASE TG_OP WHEN 'INSERT' THEN ' created' WHEN 'DELETE' THEN ' deleted' ELSE CASE WHEN TG_TABLE_NAME='pollybase_access_tokens' THEN ' revoked' ELSE ' updated' END END;
 INSERT INTO pollybase_account_events(user_id,category,event) VALUES(owner_id,category_name,event_label);
 RETURN NULL;
END;$$;
DO $$ DECLARE target text; BEGIN FOREACH target IN ARRAY ARRAY['pollybase_clusters','pollybase_access_tokens','pollybase_profiles','pollybase_account_preferences','pollybase_notification_settings','pollybase_billing_profiles'] LOOP
 IF to_regclass(target) IS NOT NULL THEN EXECUTE format('DROP TRIGGER IF EXISTS account_activity_capture ON %I',target); EXECUTE format('CREATE TRIGGER account_activity_capture AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION pollybase_capture_account_event()',target); END IF;
END LOOP;END;$$;

ALTER TABLE pollybase_clusters ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';
ALTER TABLE pollybase_clusters ADD COLUMN IF NOT EXISTS region text NOT NULL DEFAULT 'us-east-1';
ALTER TABLE pollybase_clusters ADD COLUMN IF NOT EXISTS maintenance text NOT NULL DEFAULT 'sunday';
CREATE TABLE IF NOT EXISTS pollybase_cluster_security(cluster_id uuid PRIMARY KEY REFERENCES pollybase_clusters(id) ON DELETE CASCADE,require_tls boolean NOT NULL DEFAULT true CHECK(require_tls),verify_certificates boolean NOT NULL DEFAULT true CHECK(verify_certificates),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS pollybase_cluster_cidr_rules(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),cluster_id uuid NOT NULL REFERENCES pollybase_clusters(id) ON DELETE CASCADE,network cidr NOT NULL,description text NOT NULL DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(cluster_id,network));

CREATE TABLE IF NOT EXISTS pollybase_cluster_api_keys(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),cluster_id uuid NOT NULL REFERENCES pollybase_clusters(id) ON DELETE CASCADE,user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,name text NOT NULL,environment text NOT NULL CHECK(environment IN ('development','production')),prefix text NOT NULL,token_hash text NOT NULL UNIQUE,scopes text[] NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz,last_used_at timestamptz,revoked_at timestamptz);
CREATE INDEX IF NOT EXISTS pollybase_cluster_keys_owner_idx ON pollybase_cluster_api_keys(cluster_id,user_id,created_at DESC);
DROP TRIGGER IF EXISTS account_activity_capture ON pollybase_cluster_api_keys;
CREATE OR REPLACE FUNCTION pollybase_capture_cluster_key_event() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF TG_OP='UPDATE' AND OLD.revoked_at IS NOT DISTINCT FROM NEW.revoked_at THEN RETURN NULL; END IF;IF EXISTS(SELECT 1 FROM pollybase_users WHERE id=NEW.user_id) THEN INSERT INTO pollybase_account_events(user_id,category,event) VALUES(NEW.user_id,'Access tokens',CASE WHEN TG_OP='INSERT' THEN 'Cluster API key created' ELSE 'Cluster API key revoked' END);END IF;RETURN NULL;END;$$;
CREATE TRIGGER account_activity_capture AFTER INSERT OR UPDATE ON pollybase_cluster_api_keys FOR EACH ROW EXECUTE FUNCTION pollybase_capture_cluster_key_event();

CREATE TABLE IF NOT EXISTS pollybase_database_connections(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),cluster_id uuid NOT NULL REFERENCES pollybase_clusters(id) ON DELETE CASCADE,user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,name text NOT NULL,adapter text NOT NULL CHECK(adapter IN ('postgres','neon','supabase','mongo')),region text NOT NULL DEFAULT '',host text NOT NULL,database_name text NOT NULL,credentials bytea NOT NULL,tls_verified boolean NOT NULL DEFAULT true CHECK(tls_verified),status text NOT NULL DEFAULT 'connected',server_version text NOT NULL DEFAULT '',latency_ms bigint NOT NULL DEFAULT 0,verified_at timestamptz NOT NULL DEFAULT now(),created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS pollybase_database_connections_name_idx ON pollybase_database_connections(cluster_id,lower(name));
CREATE INDEX IF NOT EXISTS pollybase_database_connections_owner_idx ON pollybase_database_connections(user_id,cluster_id);
CREATE OR REPLACE FUNCTION pollybase_capture_database_event() RETURNS trigger LANGUAGE plpgsql AS $$ DECLARE owner_id uuid;BEGIN IF TG_OP='DELETE' THEN owner_id:=OLD.user_id;ELSE owner_id:=NEW.user_id;END IF;IF TG_OP='UPDATE' THEN RETURN NULL;END IF;IF EXISTS(SELECT 1 FROM pollybase_users WHERE id=owner_id) THEN INSERT INTO pollybase_account_events(user_id,category,event) VALUES(owner_id,'Clusters',CASE WHEN TG_OP='DELETE' THEN 'Database disconnected' ELSE 'Database connected' END);END IF;RETURN NULL;END;$$;
DROP TRIGGER IF EXISTS database_activity_capture ON pollybase_database_connections;
CREATE TRIGGER database_activity_capture AFTER INSERT OR UPDATE OR DELETE ON pollybase_database_connections FOR EACH ROW EXECUTE FUNCTION pollybase_capture_database_event();
ALTER TABLE pollybase_database_connections ADD COLUMN IF NOT EXISTS capacity_bytes bigint CHECK (capacity_bytes >= 0);
ALTER TABLE pollybase_database_connections ADD COLUMN IF NOT EXISTS capacity_checked_at timestamptz;

ALTER TABLE pollybase_database_connections ADD COLUMN IF NOT EXISTS telemetry jsonb NOT NULL DEFAULT '{}';

ALTER TABLE pollybase_database_connections ADD COLUMN IF NOT EXISTS observed_attempt_at timestamptz;

CREATE TABLE IF NOT EXISTS pollybase_cluster_topologies(
 cluster_id uuid PRIMARY KEY REFERENCES pollybase_clusters(id) ON DELETE CASCADE,
 revision bigint NOT NULL DEFAULT 0,
 graph jsonb NOT NULL DEFAULT '{"positions":{},"edges":[]}',
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS pollybase_shard_revision;
CREATE TABLE IF NOT EXISTS pollybase_policy_stops(cluster_id uuid NOT NULL REFERENCES pollybase_clusters(id) ON DELETE CASCADE,policy_id uuid NOT NULL,stopped_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(cluster_id,policy_id));
CREATE TABLE IF NOT EXISTS pollybase_automation_rules(id uuid PRIMARY KEY,cluster_id uuid NOT NULL REFERENCES pollybase_clusters(id) ON DELETE CASCADE,policy_id uuid NOT NULL,name text NOT NULL CHECK(length(name) BETWEEN 2 AND 100),interval_seconds integer NOT NULL CHECK(interval_seconds IN (60,300,900,3600)),enabled boolean NOT NULL DEFAULT true,next_run timestamptz NOT NULL DEFAULT now(),lease_token uuid,lease_until timestamptz,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS pollybase_automation_runs(id uuid PRIMARY KEY,rule_id uuid NOT NULL REFERENCES pollybase_automation_rules(id) ON DELETE CASCADE,cluster_id uuid NOT NULL,rule_name text NOT NULL,status text NOT NULL CHECK(status IN ('running','succeeded','failed','stopped')),summary text NOT NULL,started_at timestamptz NOT NULL DEFAULT now(),finished_at timestamptz);
CREATE INDEX IF NOT EXISTS automation_runs_cluster ON pollybase_automation_runs(cluster_id,started_at DESC);
CREATE TABLE IF NOT EXISTS pollybase_shard_collections (
 id uuid PRIMARY KEY, cluster_id uuid NOT NULL REFERENCES pollybase_clusters(id) ON DELETE RESTRICT,
 policy_id uuid NOT NULL, name text NOT NULL, seed text NOT NULL, bucket_count integer NOT NULL DEFAULT 256,
 shard_key text NOT NULL DEFAULT 'id', copies integer NOT NULL CHECK(copies BETWEEN 1 AND 3), generation bigint NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(cluster_id,policy_id), UNIQUE(cluster_id,name)
);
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
ALTER TABLE pollybase_shard_collections ADD COLUMN IF NOT EXISTS partition_config jsonb NOT NULL DEFAULT '{"strategy":"hash"}'::jsonb;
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

ALTER TABLE pollybase_shard_collections ADD COLUMN IF NOT EXISTS table_spec jsonb;
ALTER TABLE pollybase_shard_heads ADD COLUMN IF NOT EXISTS table_dirty boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS pollybase_table_dirty ON pollybase_shard_heads(collection_id) WHERE table_dirty;

ALTER TABLE pollybase_shard_imports ADD COLUMN IF NOT EXISTS total_rows bigint;
ALTER TABLE pollybase_shard_imports ADD COLUMN IF NOT EXISTS copy_started_at timestamptz;
ALTER TABLE pollybase_shard_imports ADD COLUMN IF NOT EXISTS copy_start_rows bigint NOT NULL DEFAULT 0;

ALTER TABLE pollybase_shard_imports ADD COLUMN IF NOT EXISTS table_cursor text NOT NULL DEFAULT '';

-- A sharding policy can manage independent table collections. Switching the
-- selected table must never overwrite an existing table's routing or history.
ALTER TABLE pollybase_shard_collections DROP CONSTRAINT IF EXISTS pollybase_shard_collections_cluster_id_policy_id_key;

UPDATE pollybase_online_receipts SET response=response-'document' WHERE response ? 'document';

-- The customer-side unique registry remains authoritative even when its source
-- database is no longer selected as a storage owner.
CREATE OR REPLACE FUNCTION pollybase_guard_table_unique_source_disconnect() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM pollybase_shard_collections c WHERE c.table_spec->>'sourceId'=OLD.id::text
 AND CASE WHEN jsonb_typeof(c.table_spec->'uniques')='array' THEN jsonb_array_length(c.table_spec->'uniques') ELSE 0 END>0
 AND NOT EXISTS(SELECT 1 FROM pollybase_policy_stops p WHERE p.cluster_id=c.cluster_id AND p.policy_id=c.policy_id)
 AND EXISTS(SELECT 1 FROM pollybase_cluster_topologies t CROSS JOIN LATERAL jsonb_array_elements(coalesce(t.graph->'edges','[]'::jsonb)) edge WHERE t.cluster_id=c.cluster_id AND edge->>'id'=c.policy_id::text)) THEN
  RAISE EXCEPTION 'Connection hosts active table uniqueness constraints' USING ERRCODE='23503';
 END IF;
 RETURN OLD;
END;$$;
DROP TRIGGER IF EXISTS shard_table_unique_source_guard ON pollybase_database_connections;
CREATE TRIGGER shard_table_unique_source_guard BEFORE DELETE ON pollybase_database_connections FOR EACH ROW EXECUTE FUNCTION pollybase_guard_table_unique_source_disconnect();

ALTER TABLE pollybase_shard_buckets ADD COLUMN IF NOT EXISTS projection_clean boolean NOT NULL DEFAULT false;
ALTER TABLE pollybase_shard_collections ADD COLUMN IF NOT EXISTS rebalance_started_at timestamptz;
ALTER TABLE pollybase_shard_collections ADD COLUMN IF NOT EXISTS rebalance_total integer NOT NULL DEFAULT 0;

ALTER TABLE pollybase_shard_buckets ADD COLUMN IF NOT EXISTS public_cleaned_at timestamptz;
