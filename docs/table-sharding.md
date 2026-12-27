# Real PostgreSQL table sharding

Policies → Sharding → **Set up table sharding** enrolls a real existing table.
The selected schema and case-sensitive name are retained on every member. Rows
keep their PostgreSQL columns and built-in types. For example, `public."Hello"`
exists on both member databases, with different rows when using one copy.
Relational rows are not stored in `pollybase_shards.records`.

## Setup and migration

1. Connect at least two independent PostgreSQL databases to a saved sharding
   policy. New policies use Pollybase-managed routing: hash sharding automatically
   detects the selected table's real primary key, regardless of its column name.
   Pollybase does not add or rename a column. Existing policies retain their saved
   routing field; live routing cannot be changed in place.
2. Choose the source database and table in **Set up table sharding**. Choose one
   copy to distribute rows without a mirror, or multiple copies for mirroring.
   With two members and two copies, both members store every row.
   For range or time policies, choose an existing routing column from the table
   dropdown: a NOT NULL integer/numeric column for ranges, or a NOT NULL date or
   timestamp-with-timezone column for time. The server validates it before migration.
   Hash policies need no manual routing-column entry. Applications still supply the
   actual primary-key value when creating records; this does not generate row IDs.
3. Choose **Online** to keep using the original table through the Pollybase
   Table API while private copies are prepared. **Maintenance** freezes
   source writes and gates application access throughout copying. In that
   mode provider consoles can show partial progress in the new tables.
4. After verification, use the logical table through Pollybase. Existing
   source/destination relations are retained, not truncated or dropped. They are
   moved into `pollybase_tables.original_<collection UUID without hyphens>` and
   retain their source write fence. Do not remove these backups automatically.

Matching empty destination tables are accepted. Incompatible or populated
destinations are rejected; there is no automatic merge or duplicate-key winner.
A nonempty legacy document collection is preserved and cannot be silently
converted. An empty collection without an import/rebalance can explicitly enroll
a real table using the same setup screen.

## Online initialization

Use a unique public table name in the v1 Table API. For example, reads and
edits to `notes` go to the source while the migration runs. A source
`databaseId` identifies a physical connection and stops selecting the logical
table after activation. Rediscover the table and use its collection ID when
names overlap. Use the normal sharded write preconditions after activation.
The gateway's read-only `/v1/query` endpoint keeps using the original
`databaseId` for supported online tables. During copying it reads the source.
After activation it reconstructs committed rows from the shard owners and
evaluates the restricted SELECT on the original member. This transfers the
queried tables' rows to that member for evaluation. The combined input limit
is 10,000 live rows and 16 MiB, even with LIMIT. An oversized query fails with
413. A different member or a join mixing logical and ordinary tables can
return 409. Use the Table API for larger tables and key lookups.

In Data Workspace, select the source while copying. Grid edits and deletes
use the original row tokens. Inserts and confirmed SQL changes require the
owning policy. Wait for activation before changing the schema. Refresh the
grid after the switch to get fresh tokens. Explorer and SQL Editor results
remain scoped to the selected databases, so a single member can show only
part of a sharded table. Direct provider SQL and legacy collection calls
have their own routing rules.

The source must allow Pollybase to install triggers. Every committed insert,
update or delete records the changed keys in the same transaction. A second
edit replaces the key's token, so acknowledging an older copy cannot erase
the new work. The worker copies in batches, reads back changes, and verifies
each owner's rows against its stored history. Leave the schema and triggers
unchanged. TRUNCATE is blocked during capture.

The worker prepares destination changes in parallel before switching the
source. If new writes arrive, it can retry with a short admission pause.
Requests that encounter activation wait up to five seconds within their
own deadline. A `503 TABLE_SWITCHING` with `Retry-After: 1` means the
request did not run. Wait and retry. Pollybase checks for
remaining changes under a source lock and keeps the original as a frozen
backup. If activation is interrupted, wait for recovery in Policies. Avoid
writing directly to either copy. Check the result of a timed-out write before
retrying it. For keyed PostgreSQL Table API writes, a retained source receipt
blocks reuse on the sharded route with `WRITE_ROUTE_CHANGED`. Check the original
result before deciding whether another write is needed. Unkeyed writes and
direct SQL lack this protection. See [write outcomes](gateway-safeguards.md#write-outcomes).
Heavy writes can delay activation and grow the change journal. Allow room for
the original, the copies, their history and the journal.

The automatic subset supports owned standalone tables with one text/varchar,
UUID or integer primary-key column, up to 64 supported built-in scalar/JSON
columns, and a string/number/date/time shard column. It preserves column names,
types, NOT NULL and the primary key. The standalone path rejects RLS, foreign keys, checks,
exclusion constraints, expression/partial/custom-comparison unique indexes, custom triggers, generated columns,
partitions, inheritance and dependent views. Supported root/direct-child families
instead use [coordinated related-table migration](colocated-sharding.md), preserving
native foreign keys, portable checks and supported timestamp triggers. Other
features need a reviewed migration
design; the implementation does not drop those protections. Defaults, identities,
sequences and grants are not cloned. New typed tables are private to the gateway
role; provider default grants to other roles are revoked before activation: callers supply complete rows and IDs.

## Application gateway

The existing authenticated gateway paths work for table collections:

```http
PUT /api/clusters/CLUSTER/sharding/COLLECTION/records/42
Authorization: Bearer YOUR_CLUSTER_KEY
Content-Type: application/json
Idempotency-Key: insert-user-42-v1

{"document":{"id":42,"name":"Ada","enabled":true}}
```

Supply exactly the table's columns. The primary key must match the URL key.
The configured shard-column value determines placement; an explicit partition
key must match it. Keys are immutable. PostgreSQL validates and normalizes types.
GET/DELETE use the same record URL. Use the returned ETag with If-Match for
conditional updates and reuse the same idempotency key/body after an uncertain
write. List and scalar-equality query endpoints use the committed catalog and
typed rows, with the existing bounded pagination rules.

This is **table storage with an HTTP routing gateway**, not a PostgreSQL wire
proxy or arbitrary distributed SQL engine. Direct Supabase writes do not route
to other databases and are rejected by the enrolled table's gateway-only trigger.
Applications must use Pollybase. Privileged table owners can bypass database
triggers; they are trusted operators, not an isolation boundary. External schema
changes, trigger changes and direct writes are unsupported. Cross-shard joins,
arbitrary multi-row distributed SQL transactions and arbitrary globally distributed
SQL constraints are not provided. Supported colocated families preserve native
foreign keys on each owner. Existing native Citus support is a separate mode.

Existing relationships explicitly configured on managed tables can use the
[related-write atomic coordinator](atomic-coordinator.md) for native constraint
validation and recovery. Colocated families use gateway-managed commits without prepared transactions; consistent reads must go through the Pollybase API. Direct provider SQL may observe intermediate changes. Supported related source families can
also enroll together and rebalance through the shared group coordinator.

## Commit, recovery and movement

Each table has its own typed immutable history relation under
`pollybase_tables.h_<collection UUID>`. It stores actual typed columns, version,
bucket, checksum and tombstone metadata; it is not a shared JSON payload table.
The control-plane transaction publishes a version only after every required
copy has staged that typed version. The gateway then publishes the current row
into the public table before returning successful completion. Local publication
is monotonic and serialized with row operations and routing cutover.

A failure after the control commit returns an uncertain/retry error. Durable
dirty-row markers let the worker repair public-table publication after restart;
retrying the original operation resolves its receipt without duplicate rows.
Gateway reads use the catalog's exact typed version, so they do not expose a
partially staged or stale public-table value. Direct SQL reads of an individual
member are not a globally consistent view and may observe partial publication
during a failed operation or a rebalance.

Membership changes copy and verify typed versions and publish destination rows
before switching bucket owners. Old public rows and typed history are removed
only after the existing retirement grace and active-owner checks. Superseded
typed versions use the existing 24-hour compaction grace. Original source backups
and orphan versions from uncommitted first attempts are retained for explicit
operator reconciliation.

Interrupted maintenance migrations remain unavailable; their enrolled source
may stay frozen. **Resume table migration** reuses the reviewed source OID
and durable operation receipts, including after partial table activation. It
does not read the newly sharded public table as if it were the original source.
Resolve the reported schema/connectivity issue before retrying. Deleting a policy
stops routing; it does not undo its source fence or restore the original table.

Integration tests use disposable PostgreSQL databases to verify real-table row
placement, source preservation, CRUD, retries, destination conflict rejection,
activation-response-loss recovery, failed-publication repair and expansion to a
third database. These tests are not production capacity, HA or restore
certification. Keep metadata/member backups and test coordinated recovery.

## Global unique constraints

Ordinary column-based btree UNIQUE constraints and unique indexes are supported,
including composite keys, included non-key columns, and NULLS NOT DISTINCT.
Uniqueness is enforced across every member by a private, typed PostgreSQL
registry on the customer's designated source database. It uses PostgreSQL unique indexes with the same
key columns and NULL rules, rather than approximating equality with JSON hashes.

An insert or update reserves its unique values on the customer database before
committing the control-plane record head and receipt. A durable pending key is
reconciled against that head before the next reservation, restoring the prior
claim after a failed write and retaining the new claim after a successful write. Concurrent unique
operations use bounded, nonblocking admission; a busy request returns a retryable
503, and a duplicate returns 409 naming the unique key without exposing the
existing value or record. Reuse the original idempotency key when retrying.

Source unique constraints are retained on the original backup. Public shard
tables use the gateway-only write trigger; global uniqueness is enforced by the
gateway registry, not independently recreated local UNIQUE indexes. Direct
member SQL reads can include temporarily retained copies during redistribution
or incomplete publication and do not define the global logical table.

Custom collations/opclasses and expression or partial unique indexes still need
a separate migration so their comparison/predicate semantics are not changed.
Registry values remain customer data and belong in customer-database backups
and access controls. The registry follows the reviewed source constraints; this
does not silently add uniqueness rules to already-active table collections.

## Migration progress and table visibility

Migration status reports preparation, source fencing, copying, verification,
and publication separately. During copying, progress uses committed row heads
rather than the last batch checkpoint. Copy ETA is calculated from the measured
rate for the current attempt after at least three rows and three seconds; it
remains unknown before sufficient samples. Verification/publication show a
finalizing state because copying speed cannot predict their duration reliably.

Destination tables are published before copying begins; their partial contents
are a migration preview, with gateway writes fenced and provider default grants
revoked. Supabase may need a Table Editor refresh to discover the new relation. The
storage response distinguishes `preparing`, `staging`, and a public-ready table,
and includes the actual physical relation and intended public table. Activation
notifies PostgREST to reload its schema cache. A Supabase Studio tab opened before
publication may still need its table list refreshed.

Table migrations save a keyset cursor and copied count after each verified batch.
After interruption, **Resume table migration** continues from that checkpoint;
an uncheckpointed tail replays with the same idempotency keys. The frozen source
is resolved by its reviewed OID. Final verification rechecks every original row
and republishes committed rows, repairing missing or changed public projections.
Missing history, schema changes, or a changed source fence stop recovery safely.
**Manage shards** edits storage membership and copies for the configured
table; the Table selector changes the selected collection. Only policy-connected databases
are eligible.

## Customer data residency and table selection

Full rows, typed history and global uniqueness values live only on customer-connected databases. Native typed uniqueness indexes now reside in the original source database under `pollybase_tables.u_<collection>`. The control plane stores routing metadata (including record and partition identifiers), versions, counts, constraint definitions and integrity/idempotency digests, rather than row bodies or unique-column values. The source connection remains required for uniqueness admission even if its storage membership changes.

Serialized uniqueness admission first reconciles a durable customer-side pending key against the committed routing head. This restores old claims after failed writes and retains new claims after successful writes, including a lost response. The customer-side reservation commits before the control head; the next admission resolves an uncertain outcome before using those values again. A background upgrade transfers legacy control-side uniqueness registries to the customer's source database and drops the old control relation only after a successful remote commit. Unavailable source connections leave the legacy copy intact for retry; they are never silently dropped.

**Manage shards → Table** selects among independent tables enrolled under the policy. **Shard another table** enrolls a new table with its own collection endpoint. Existing tables, their contents and their endpoints remain intact. Connecting another database in Topology makes it eligible; select it and apply membership to start rebalancing the chosen table. The spinner and bucket progress reflect rebalancing separately from the original table migration.

Missing registered public projections are checked periodically. Recovery never replaces an existing relation: it recreates only a missing, active registered table with revoked provider default grants and the gateway write fence, then republishes committed versions from customer-side typed history. Durable dirty-head markers survive interruption. Publication replays even when an applied marker already names that revision. The UI reports restoration progress separately from migration and rebalance. Missing history or an incompatible existing relation requires operator recovery; it is not overwritten.

When another database is connected to a policy but is absent from the selected table's accepted placement plan, its action becomes **Initialize sharding**. Choose an enrolled table to extend its membership across the connected databases, or choose another source table to create an independent table collection. Connecting a node alone does not migrate rows. The API reports the desired `plannedNodes` separately from current owners, so an accepted initialization is recognized immediately and survives reloads while rebalancing runs. Existing records and endpoints remain intact.

## Public rows after a rebalance

A move copies and verifies the destination before switching the bucket's owners. A durable cleanup queue then removes that bucket's rows and applied markers from retired **public** tables promptly. It refuses to delete from an active owner and serializes with writers through the bucket lock. Only private immutable history waits for the one-hour grace, allowing reads that began before cutover to finish. Failed cleanup retries leave progress visible. With one copy, completed public cleanup leaves each live key on exactly one current shard; multiple configured copies intentionally mirror rows. Original migration backups remain separate frozen private relations.

Progress is presented once per policy. ETA is always labeled: a dash means an estimate is not yet supported by enough samples, while a numeric estimate is retained between polls. Initial copying uses measured row throughput; rebalance uses changed-bucket throughput rather than a fabricated time.

## PollyDB members

Ready [isolated PollyDB partitions](isolated-pollydb.md) can participate alongside external PostgreSQL. Legacy shared partitions must be migrated first. Isolation creates a database and restricted role on the existing RDS instance; it does not allocate dedicated compute or another RDS instance. Migration copies, retained originals, and typed history count toward each partition’s allocation.

## Table allowance

Developer accounts can shard up to **2 tables**, Pro **5**, Business Basic **7**, and Business Pro **9**. Enterprise includes **10 tables by default**, with a private subscription override for negotiated limits; contact us for Enterprise pricing. This account allowance is shared across clusters and policies, including existing collection reservations and native SQL sharding jobs. Concurrent creation is checked under the account lock. Existing tables remain manageable when the allowance is full.

Use **Add table** in the sharded tables section, then select a source database, table, and copy count. Table buttons switch the displayed runtime without changing other tables. The usage indicator comes from the backend and updates after creation. Initializing an existing table on changed connections does not consume another table slot.

The source-table dropdown is a checkbox list. New hash-sharded tables can be
selected together up to the remaining account allowance; blocked tables and
extra unchecked choices at the limit are disabled. Each table keeps its own
primary key. An existing collection or a table requiring a custom routing column
is configured individually. Independent tables start through sequential requests;
the first failure stops the batch, and earlier successful starts remain active.
The server still enforces the account limit if concurrent requests consume slots.
Related tables are selected as one complete family and enrolled in one transaction;
each logical table consumes a slot. Applying membership to any member rebalances
the whole family. An item foreign-key update can move it between owners atomically.
The setup dialog has a scrolling body and fixed actions, without an inner card.
The source checklist opens as a floating native popover above the form rather
than expanding the card. It flips above the trigger when space below is limited,
supports keyboard navigation and Escape, and retains account-limit enforcement.

Relational table discovery checks sharding compatibility separately from generic
JSON imports. Supported related families, portable CHECK constraints and plain
timestamp-update triggers are accepted by the group path. Unsupported graphs,
exclusion constraints, other custom triggers, RLS, dependent views or unsupported
column features are disabled with reasons before migration. Migration rechecks the catalog to
catch changes after discovery. Existing protections are never removed to make a
table eligible. Unsupported tables remain usable as direct connected databases.
See [colocated-sharding.md](colocated-sharding.md) for the supported graph and
maintenance/backup contract.

## Global table reads

The updated SDK table-select gateway supports typed column sorting and range,
LIKE/ILIKE, inequality and null filters on ready typed collections. Results come
from digest-verified committed history, deduplicated across mirrors, and are
filtered and sorted globally before paging. The primary key breaks sort ties;
text uses C collation and NULLs sort last. Bigint and numeric values remain strings
in responses to preserve precision.

This bounded engine scans up to 10,000 live rows and 16 MiB of row payload per
request under the existing 15-second deadline. It stages temporary rows only on a
customer shard connection, requires TEMP permission, and rolls them back after
the query. Each page repeats the scan; there is no snapshot across pages. A budget
or committed-version availability failure returns an error, never partial success.
`from().explain()` reports these limits. Equality-only default reads keep the
existing streaming path; the lower-level collection query API is unchanged.
