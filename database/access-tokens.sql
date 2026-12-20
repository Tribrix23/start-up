CREATE TABLE IF NOT EXISTS pollybase_access_tokens (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES pollybase_users(id) ON DELETE CASCADE,
 name text NOT NULL, prefix text NOT NULL, token_hash text NOT NULL UNIQUE, scopes text[] NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz, last_used_at timestamptz, revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS pollybase_access_tokens_owner_idx ON pollybase_access_tokens(user_id);
