# Colocated related-table sharding

Automatic family enrollment supports online initialization or maintenance migration, shared-group rebalancing and atomic child reparenting for the relationship shape below. Both `categories` and `items` are sharded logical tables. Each category and its referencing items share a partition and owners. Categories are replicated to every database only when the selected copy count requires it.

## Supported source family

Select one owned PostgreSQL root and its direct children from the same source database. Each child must have one validated, nondeferrable, single-column foreign key to the root's single-column primary key, with matching types. Select the complete incoming/outgoing relationship family. Independent tables, cycles, multiple parents, composite foreign keys and deeper graphs cannot join this group.

Delete actions CASCADE, SET NULL, RESTRICT and NO ACTION are supported. SET NULL requires a nullable foreign key. Primary keys stay immutable. Builtin typed columns, bounded portable CHECK expressions and a plain BEFORE UPDATE `updated_at = NOW()` trigger are preserved. Arbitrary functions, custom triggers/operators/types, RLS, generated columns, exclusions, dependent views and unsupported column features remain blocked with reasons. Defaults, identities, grants and sequences are not cloned; applications supply IDs and complete insert values. Source catalog fingerprints are rechecked before work.

The initial source must be among the chosen databases. The saved policy must use hash sharding. Related families use gateway-managed coordination with ordinary PostgreSQL transactions; `max_prepared_transactions=0` is supported. The control database and providers must have durable storage settings (`fsync=on`, `full_page_writes=on`). See [atomic-coordinator.md](atomic-coordinator.md) for the API visibility guarantee and recovery protocol.

## Setup and account limits

The source checklist selects a related family together. Enrollment reserves all logical table slots in one account transaction. A categories/items family consumes **two slots**; additional physical copies do not consume logical table slots. Existing account limits apply across clusters: Developer 2, Pro 5, Business Basic 7, Business Pro 9, Enterprise 10 by default or its negotiated override. Rejected reservations leave no partial group, collection or source fence.

```http
POST /api/clusters/CLUSTER/sharding/groups
Content-Type: application/json

{
  "policyId": "POLICY_UUID",
  "sourceId": "SOURCE_CONNECTION_UUID",
  "nodes": ["SOURCE_CONNECTION_UUID", "SECOND_CONNECTION_UUID"],
  "copies": 1,
  "confirmMaintenance": true,
  "tables": [
    {"schema": "public", "table": "categories"},
    {"schema": "public", "table": "items"}
  ]
}
```

The response is 202 with `groupId`. GET on the same path returns durable state, errors, member collections, tables and generation. Existing SDK and table endpoints resolve each logical table independently after activation.

Opening setup automatically calls `GET /sharding/groups?readiness=1&policyId=POLICY&nodes=ID1,ID2`
before table selection. A compatibility panel lists the Pollybase service and
every policy connection with Ready, Not supported, or Could not verify status,
plus an explanation for each blocked or unverified connection. Source database
choices display their status too. Related families are disabled with a reason
until the policy databases pass; independent tables remain inspectable. Check
again refreshes all statuses, and reopening the dialog always performs a new check.
The read-only check validates current
policy ownership/membership and reports durability readiness for the
control service and each connected database. Submission rechecks the settings.
Readiness failures create no group and reserve no table slots. A successful check
does not guarantee a pooled connection
will support every required operation.

Customers do not need application source-code access or configuration changes.
Control-database setup belongs to the Pollybase operator. Prepared transactions
are not required for this mode and customer database servers are not reconfigured.
Unreachable or unsafe connections remain blocked with a per-connection reason.
Consistent related-table reads must use the Pollybase API.

## Migration and shared rebalance

With [online initialization](table-sharding.md#online-initialization), the v1 Table API continues to use the original parent and child tables during copying. For example, changing an item's category updates the source and records its key for replay. The worker checks every change journal while holding all source locks in one transaction. Requests can wait during the final switch. Pollybase activates routing for the family in one control transaction after the destinations and references are ready. An interrupted switch can delay the family until recovery.

With **Maintenance**, the worker prepares and fences the whole family before copying. Parents are copied before children. Native foreign keys and CHECK constraints validate destinations. Original relations remain frozen private `pollybase_tables.original_<collection>` backups. Workers resume from durable checkpoints after interruption. API access waits for every member.

Changing membership or copy count through any member's existing membership endpoint stages one shared target map for the entire family. The worker prepares targets, copies bounded pages, independently verifies immutable versions and public projections, then switches every member generation and owner map in one control transaction. Missing projections can be repaired from verified committed history before cutover. Old public children are removed before parents. Old immutable history waits for the one-hour read grace before retirement; original migration backups are retained.

Each maintenance executor receives a monotonic epoch persisted in the control DB and every provider. Native write guards lock/check it inside publication and provider transactions. A replaced worker cannot publish with an old epoch or regress the saved phase. Policy stop cancels active maintenance.

Maintenance pauses related reads and writes; current conservative admission covers the cluster. Interrupted work remains unavailable until it safely resumes. This is not online, zero-downtime rebalancing. Provider copying and cleanup still have network cost, so large families require a measured maintenance window.

## Moving an item

Update the child's foreign key using the existing SDK update or collection replacement. The coordinator derives the new partition, includes old and new owners in the recoverable operation, checks the destination parent, removes obsolete public copies and changes the canonical head with the write. Reuse the same idempotency key, body and version after an uncertain response.

```js
const items = db.collection(itemsCollectionId);
const item = await items.get('42');
await items.put(item.key, {...item.document, category_id: 7}, {
  ifMatch: item.version,
  idempotencyKey: 'move-item-42-category-7-v1'
});
```

Root partitions use `root:<canonical primary key>`. New nullable children get distinct orphan partitions. SET NULL retains the child's authoritative prior partition. A later nonnull FK update moves it to the new parent's owners. Explicit client partitions cannot override this derivation. A hot category remains together and can overload an owner; automatic hotspot splitting is not provided.

Parent cascades and child writes use the durable journal, participant receipts, native constraints and API recovery barriers described in [atomic-coordinator.md](atomic-coordinator.md). Direct provider SQL readers do not receive a shared cross-database snapshot or simultaneous commit visibility. Privileged provider owners are trusted and must not bypass guards or modify managed schemas.

## Backup and recovery

Policy logical snapshots hold the related-write shared read barrier for the entire stream and reject snapshots during group maintenance/recovery. Include referenced parents. That archive restores independent recovery tables; it does not rebuild the live group coordinator.

For a live group restore, pause admissions and maintenance, resolve all pending operations (including prepared participants from legacy operations), and capture the control DB and **all** providers at the same quiescent logical point. Preserve routing, epochs, versions, public rows, constraints, heads, receipts, uniqueness registries and journal decisions. Rebind restored provider connections before opening access. Partial restores stay unavailable. Resuming an unfinished initial import from logical dumps additionally requires reviewed source OID/fingerprint rebinding because PostgreSQL can assign different OIDs on restore. The active-group restore drill does not establish recovery of unfinished imports from arbitrary dumps.

## Verification

Run the fixtures against disposable PostgreSQL databases only:

```powershell
$env:TEST_DATABASE_URL = '<private disposable PostgreSQL administrator connection>'
go -C backend test -run '^TestColocatedLiveRuntime$' -v -count=1 -timeout=8m .

$env:TEST_REPLICATION_POSTGRES_BIN = 'C:/Program Files/PostgreSQL/19/bin'
go -C backend test -run '^TestColocatedGatewayZeroPrepared$' -v -count=1 -timeout=8m .
go -C backend test -run '^TestColocatedGatewayMirrorsZeroPrepared$' -v -count=1 -timeout=8m .
go -C backend test ./...
```

The fixture creates one control and three provider databases, migrates 32 categories and 96 items, and inspects real SQL storage and routing. It covers atomic quota reservation/rejection, destination outage after source fencing, CHECK/FK rejection without head advancement, cross-owner moves with a committed transaction whose reply is lost, recovery and idempotent replay, SET NULL with a lost commit reply and idempotent recovery, nullable inserts/reparenting, shared rebalance, missing projection repair, SDK old-ETag retry, primary-key rejection, stale-worker rejection and expired history cleanup. A quiesced pg_dump/pg_restore drill restores the complete active family and executes a new related move against restored databases.

The single-copy fixture uses isolated databases on one local PostgreSQL instance. The mirrored fixture starts three independent local PostgreSQL servers, uses two copies per row, and runs the same failure, rebalance and restore workflow with prepared transactions disabled. These tests do not simulate AWS host loss, establish production capacity or replace deployment-specific restore/load drills. Routing microbenchmarks and the optional legacy atomic-coordinator load drill are separate measurements; neither is a WAN group-rebalance benchmark.
