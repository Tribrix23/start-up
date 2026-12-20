ALTER TABLE pollybase_database_connections ADD COLUMN IF NOT EXISTS capacity_bytes bigint CHECK (capacity_bytes >= 0);
ALTER TABLE pollybase_database_connections ADD COLUMN IF NOT EXISTS capacity_checked_at timestamptz;
