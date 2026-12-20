ALTER TABLE pollybase_profiles ADD COLUMN IF NOT EXISTS username text NOT NULL DEFAULT '';
ALTER TABLE pollybase_sessions ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}';
CREATE TABLE IF NOT EXISTS pollybase_account_preferences(user_id uuid PRIMARY KEY REFERENCES pollybase_users(id) ON DELETE CASCADE, settings jsonb NOT NULL DEFAULT '{}',updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS pollybase_login_events(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,metadata jsonb NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS pollybase_login_events_user_date_idx ON pollybase_login_events(user_id,created_at DESC);
