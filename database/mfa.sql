CREATE TABLE IF NOT EXISTS pollybase_mfa(user_id uuid PRIMARY KEY REFERENCES pollybase_users(id) ON DELETE CASCADE,secret text, pending_secret text,pending_until timestamptz,enabled boolean NOT NULL DEFAULT false,last_step bigint NOT NULL DEFAULT -1,require_destructive boolean NOT NULL DEFAULT false);
CREATE TABLE IF NOT EXISTS pollybase_recovery_codes(user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,code_hash text NOT NULL,PRIMARY KEY(user_id,code_hash));
CREATE TABLE IF NOT EXISTS pollybase_passkeys(id text PRIMARY KEY,user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,public_key bytea NOT NULL,counter bigint NOT NULL,transports jsonb NOT NULL DEFAULT '[]',created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS pollybase_passkeys_user_idx ON pollybase_passkeys(user_id);
CREATE TABLE IF NOT EXISTS pollybase_security_challenges(id text PRIMARY KEY,user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,purpose text NOT NULL,challenge text,session_hash text,attempts integer NOT NULL DEFAULT 0,expires_at timestamptz NOT NULL DEFAULT now()+interval '5 minutes');
CREATE INDEX IF NOT EXISTS pollybase_security_challenges_expiry_idx ON pollybase_security_challenges(expires_at);
ALTER TABLE pollybase_sessions ADD COLUMN IF NOT EXISTS mfa_verified_at timestamptz;
