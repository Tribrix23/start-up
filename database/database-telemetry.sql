ALTER TABLE pollybase_database_connections ADD COLUMN IF NOT EXISTS telemetry jsonb NOT NULL DEFAULT '{}';
