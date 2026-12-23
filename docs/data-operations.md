# Data Operations

The Migrations page supports ordinary PostgreSQL copies and logical policy migrations.
Each job requires an active subscription with migration capacity. Pro allows two
destination tables, Business Basic four, Business Pro eight and Enterprise up to
the worker ceiling of 32. Related tables count toward the limit.

## Managed tables

1. Choose the owning sharding policy with all members selected. From a single
   database, use the policy shortcut under the protected table.
2. Choose the tables whose **rows** you want. For a database destination, the
   planner follows supported foreign keys and includes referenced structures.
   Select a referenced table too to include its data. Ordinary table copies run
   as a separate job.
3. Choose an independent PostgreSQL database or a different active sharding
   policy. Policy destinations require disjoint members, matching enrolled
   tables and any required reference rows already in place.
4. Review the changes and pause writes on both sides. The worker rechecks
   ownership, plan, membership, connection identity, schemas, existing grants
   and placement generation. A changed plan requires a fresh review.
5. Verify the result before switching applications. No job deletes the source,
   changes application routing or automatically grants new roles access.

The worker locks the selected collections while scanning committed, non-deleted
heads. It reads the exact typed revision from an owner and checks the primary
key and stored digest. It never uses physical row estimates for this copy.
For unversioned policy reference tables, identical rows collapse and conflicting
values under the same key abort the transaction. Pause writes because reference
snapshots are per connection. A maintenance window is required.

**One database.** PostgreSQL transaction status functions and temporary tables
are required. New tables have default grants revoked. Reuse is opt-in and keeps
the destination's permissions. Check those permissions before authorizing a
copy. No existing row is overwritten. Missing columns can be added without
backfilling existing rows. Required columns on populated tables, mismatched
keys, extra columns, RLS, unsupported defaults, custom triggers, unsupported
indexes or constraints stop publication. The worker verifies typed values and
records destination transaction identity, counts and content digests for retry.
All tables in the managed copy commit together.

If only a referenced structure was requested, the new foreign key uses
`NOT VALID`. It protects new writes while earlier references may be unresolved.
Before cutover, plan a second migration of the parent rows to the same database,
enable compatible reuse, and review the pending relationship validation. Missing
parents roll that job back. The automatic path supports single-column public
foreign keys and supported unique keys.

**Another policy.** The worker uses destination shard keys, checks references,
stages immutable versions and verifies each required owner. Destination heads
commit in one control transaction. Projection publication follows the commit.
Retry resumes publication if it was interrupted. A post-commit failure can
therefore leave live logical rows awaiting publication. Uncommitted history
versions never become logical records. The job cannot be cancelled after the
commit decision. No background change tracking or automated cutover is implied.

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

Physical copies exclude managed projections because they can contain replicas
and retired rows. Use a managed migration above for a new destination. Use
Policies for redistribution within the same policy.

## Completion and recovery

Success preserves sources and leaves application routing unchanged. Review the
destination and switch applications explicitly. No source cleanup is performed.
The [Backups & Recovery](backups.md) tab creates encrypted on-demand table
snapshots. Migration copies do not replace those snapshots, scheduled provider
backups, provider recovery points, or point-in-time recovery.

## Validation

`go test -run TestOperation -v .` in `backend` runs plan validation. Setting
`TEST_DATABASE_URL` to an isolated PostgreSQL instance also runs real copying,
consolidation, duplicate rejection, schema mismatch rollback, cancellation,
destination protection, lost-commit recovery, durable-worker and all-route
preflight tests. The live fixture creates and drops its own databases and schema;
it must never point at a production database.
