ALTER TABLE pollybase_sessions ADD COLUMN IF NOT EXISTS id uuid NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX IF NOT EXISTS pollybase_sessions_id_idx ON pollybase_sessions(id);
