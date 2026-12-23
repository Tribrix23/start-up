# Data Operations

The Migrations page supports verified PostgreSQL table copies and links managed
shard redistribution to the existing sharding runtime.

## Table copies

1. Choose a connected database or a sharding policy's database set. Selecting a
   policy selects all its PostgreSQL databases; individual databases can be
   deselected for a partial copy.
2. Inspect and select public tables. Inspection reports unsupported schemas.
3. Combine the sources into one destination, or map each source to a distinct
   destination. Destinations must be outside the selected source set.
4. Review mappings and compatibility. Pause source writes before confirming.
5. Start the durable job and monitor it in migration history.

Source inspection counts up to 10,001 visible rows per table, with a short time
budget. Small-table counts are exact at inspection time. Larger counts are
explicitly marked as estimates or lower bounds; unavailable statistics are
never displayed as zero. Managed-table counts describe physical rows, which
may include replicas. Row-level-security tables are not live-counted here.

The worker rechecks all mappings before creating anything. It copies one output
table per transaction, compares row counts and order-independent row-content
checksums, then publishes that table. Duplicate primary keys, existing destination
tables, incompatible source schemas and unsupported constraints fail closed.

Sources are read using repeatable-read transactions. Snapshots are consistent per
source database, not across independent servers. Writes must remain paused for a
consistent consolidation. This is a copy workflow, not change-data capture.

Each output table commits independently. Earlier verified tables remain if a
later table fails. Cancellation rolls back the current unfinished table. Retry
continues with unfinished tables. If a commit response is lost, a table comment
containing the job ID, route index, row count and content checksum allows recovery
to recognize and verify that committed table without inserting it twice. Do not
remove its comment or modify a destination while its job is unfinished.

Only plans and progress are stored centrally. Customer row payloads stream
between customer connections. An advisory session lock prevents simultaneous
workers from executing the same job; an interrupted worker releases its lock and
the next worker retries the uncommitted table.

## Supported schemas

Copies currently require a single-column primary key, built-in scalar types with
a lossless JSONB round trip, compatible column definitions across combined
sources, and no row-level security. Supported defaults are `now()`,
`CURRENT_TIMESTAMP`, `gen_random_uuid()`, `true` and `false`.

Foreign keys, check/unique constraints, custom triggers, custom collations,
generated/identity columns, sequence defaults and unsupported types require an
explicit schema migration first. Secondary indexes and grants are not copied;
the wizard states this before confirmation.

Managed table projections are deliberately excluded from physical table copies:
they can contain replicas and retired rows. Use **Redistribute managed shards instead** to open Policies and redistribute
logical records within an existing policy, with the runtime's progress and
recovery. Consolidating managed collections into an independent database and
moving collections between policies are not supported by this copy engine.

## Completion and recovery

Success preserves sources and leaves application routing unchanged. Review the
destination and switch applications explicitly. No source cleanup is performed.
Migration copies do not implement scheduled backups, provider recovery points,
or point-in-time recovery.

## Validation

`go test -run TestOperation -v .` in `backend` runs plan validation. Setting
`TEST_DATABASE_URL` to an isolated PostgreSQL instance also runs real copying,
consolidation, duplicate rejection, schema mismatch rollback, cancellation,
destination protection, lost-commit recovery, durable-worker and all-route
preflight tests. The live fixture creates and drops its own databases and schema;
it must never point at a production database.
