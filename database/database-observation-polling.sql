ALTER TABLE pollybase_database_connections ADD COLUMN IF NOT EXISTS observed_attempt_at timestamptz;
