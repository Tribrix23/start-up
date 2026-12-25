-- Google sign-in migration. Apply after the base authentication schema.
-- Additive only; existing users and sessions are preserved.

ALTER TABLE pollybase_users ADD COLUMN IF NOT EXISTS google_link_version bigint NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS pollybase_google_identities (
  client_id text NOT NULL, subject text NOT NULL,
  user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(client_id,subject), UNIQUE(client_id,user_id)
);
CREATE TABLE IF NOT EXISTS pollybase_google_flows (
  id text PRIMARY KEY, client_id text NOT NULL, browser_hash text NOT NULL, verifier text NOT NULL, nonce text NOT NULL,
  intent text NOT NULL CHECK(intent IN ('login','register','link')), return_to text,
  link_user uuid REFERENCES pollybase_users(id) ON DELETE CASCADE, link_session_hash text,
  link_version bigint NOT NULL DEFAULT 0, expires_at timestamptz NOT NULL DEFAULT now()+interval '10 minutes'
);
CREATE INDEX IF NOT EXISTS google_flows_expiry ON pollybase_google_flows(expires_at);
