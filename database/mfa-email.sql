ALTER TABLE pollybase_mfa ADD COLUMN IF NOT EXISTS email_enabled boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS pollybase_mfa_email_codes(id text PRIMARY KEY,user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,binding text NOT NULL,purpose text NOT NULL,code_hash text NOT NULL,attempts integer NOT NULL DEFAULT 0,sent boolean NOT NULL DEFAULT false,expires_at timestamptz NOT NULL DEFAULT now()+interval '5 minutes');
CREATE INDEX IF NOT EXISTS pollybase_mfa_email_expiry_idx ON pollybase_mfa_email_codes(expires_at);
