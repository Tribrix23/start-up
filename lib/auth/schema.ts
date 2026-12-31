import { idleMinutes } from "./idle-policy.ts";
import "server-only";
import { database } from "../db.ts";

export const authSchemaSql = `
CREATE TABLE IF NOT EXISTS pollybase_users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash text NOT NULL,
  email_verified_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE pollybase_users ADD COLUMN IF NOT EXISTS github_link_version bigint NOT NULL DEFAULT 0;
ALTER TABLE pollybase_users ADD COLUMN IF NOT EXISTS google_link_version bigint NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS pollybase_google_identities (
  client_id text NOT NULL, subject text NOT NULL,
  user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(client_id,subject), UNIQUE(client_id,user_id)
);
ALTER TABLE pollybase_google_identities ADD COLUMN IF NOT EXISTS avatar_url text;
CREATE TABLE IF NOT EXISTS pollybase_google_flows (
  id text PRIMARY KEY, client_id text NOT NULL, browser_hash text NOT NULL, verifier text NOT NULL, nonce text NOT NULL,
  intent text NOT NULL CHECK(intent IN ('login','register','link')), return_to text,
  link_user uuid REFERENCES pollybase_users(id) ON DELETE CASCADE, link_session_hash text,
  link_version bigint NOT NULL DEFAULT 0, expires_at timestamptz NOT NULL DEFAULT now()+interval '10 minutes'
);
CREATE INDEX IF NOT EXISTS google_flows_expiry ON pollybase_google_flows(expires_at);
CREATE TABLE IF NOT EXISTS pollybase_oauth_identities(
 provider text NOT NULL CHECK(provider='github'),subject text NOT NULL,
 user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(provider,subject),UNIQUE(user_id,provider));
CREATE TABLE IF NOT EXISTS pollybase_oauth_transactions(
 state_hash text PRIMARY KEY,browser_hash text NOT NULL,verifier text NOT NULL,
 intent text NOT NULL CHECK(intent IN ('login','register','link')),return_to text,
 link_user uuid REFERENCES pollybase_users(id) ON DELETE CASCADE,link_session_hash text,
 expires_at timestamptz NOT NULL DEFAULT now()+interval '10 minutes');
ALTER TABLE pollybase_oauth_transactions ADD COLUMN IF NOT EXISTS link_version bigint NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS oauth_transactions_expiry ON pollybase_oauth_transactions(expires_at);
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
ALTER TABLE pollybase_sessions ADD COLUMN IF NOT EXISTS last_seen_at timestamptz NOT NULL DEFAULT now();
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
ALTER TABLE pollybase_users ADD COLUMN IF NOT EXISTS workspace_tour_seen boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS pollybase_account_preferences(user_id uuid PRIMARY KEY REFERENCES pollybase_users(id) ON DELETE CASCADE, settings jsonb NOT NULL DEFAULT '{}',updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS pollybase_login_events(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,metadata jsonb NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE pollybase_login_events ADD COLUMN IF NOT EXISTS device_hash text;
CREATE INDEX IF NOT EXISTS pollybase_known_device_idx ON pollybase_login_events(user_id,device_hash,created_at DESC);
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
`;

let schema: Promise<unknown> | undefined;
export async function ensureAuthSchema() {
  schema ??= database().query(authSchemaSql).then(async () => {
    // Shorten legacy persistent sessions on rollout or after reducing the idle limit.
    await database().query(`UPDATE pollybase_sessions SET expires_at=last_seen_at+$1*interval '1 minute'
      WHERE expires_at>now() AND expires_at>last_seen_at+$1*interval '1 minute'`, [idleMinutes]);
  }).catch(error => { schema = undefined; throw error; });
  await schema;
}
