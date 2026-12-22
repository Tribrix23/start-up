# Legacy JSON document sharding

New table deployments use [real PostgreSQL table sharding](table-sharding.md). The Policies setup screen now defaults to that mode. This document describes the preserved legacy JSON collection mode.

This is a running record API and background redistribution worker, not transparent SQL sharding. It stores new API-managed JSON objects in a dedicated `pollybase_shards` schema on enrolled PostgreSQL databases. It can import a selected PostgreSQL table using an offline snapshot or an opt-in online migration. Online migration installs source capture and fencing triggers, routes application traffic to the original table during copying, and switches to managed documents after journal verification. It retains the original rows and fences original-table writes at cutover. MongoDB, arbitrary SQL, joins, cross-record transactions, and transparent relational-table replacement are not implemented.

The implementation has integration coverage against real disposable PostgreSQL databases. That is not production certification: independent operational review, load testing, recovery drills, and provider/failure-domain verification are required before entrusting production data to it.

## Start and use a collection

1. Connect at least two **different physical PostgreSQL databases**. Two connection names for the same database are rejected using a database-resident identity marker. Cloned identity markers are also rejected until separately reconciled.
2. Save a sharding policy. Hash distributes stable keys such as `device_id`; numeric range groups values using explicit increasing decimal boundaries; time groups ISO dates or RFC3339 timestamps by UTC day or month. The shard-key field defaults to `id` and names a source column or JSON field. The immutable routing map uses 256 virtual buckets independently of the number of physical databases.

Numeric range boundaries use exact decimal comparisons, including IDs beyond JavaScript's safe integer limit. With boundaries `1000,10000`, the groups are values below 1000, values from 1000 to below 10000, and values at least 10000. Each group occupies one virtual bucket. Groups may share a physical database; skewed groups can produce hot spots. Inputs must be decimal notation, without exponents.

Time grouping normalizes timezone-aware timestamps to UTC before choosing the daily or monthly bucket. Date-only values use UTC midnight. Periods may share a bucket or database. A busy current period can create a hot spot. Query execution does not currently prune by range or time; these strategies control placement and grouping, not a native PostgreSQL partitioned-table layout.

The strategy, range boundaries/time interval, and shard key are persisted with the collection and locked after activation. API writes and snapshot/online imports use that same stored routing configuration. Hash routing is unchanged for existing collections. Changing database membership moves existing buckets without changing partition rules.
3. In Policies, choose **Set up live collection**, select members, choose copy count, and supply a collection name. Enrollment creates the managed schema. Optionally select a source connection and eligible table to copy its existing rows as a consistent snapshot before the collection becomes available. The database role needs permission to create that schema and its tables.
4. Use the collection API through an application server. A cluster key with `gateway:read` reads records; `gateway:write` writes/deletes them. Membership operations require `cluster:orchestrate`. Never put a write key in browser code.
5. Once another database is connected, use **Manage shards** to add it. The persisted worker redistributes affected buckets automatically while reads keep using their active owner map.

Run the persistent Go service as well as Next.js for local development. Keep the control-plane PostgreSQL database available and backed up; it is the authority for ownership, committed versions, and idempotency. Production control-plane failover must preserve committed metadata and sequence state, not restore an older routing map independently of shard contents.

## Record API

Base path: `/api/clusters/CLUSTER_ID/sharding/COLLECTION_ID`.

```http
PUT /records/event-001
Authorization: Bearer YOUR_CLUSTER_KEY
Content-Type: application/json
Idempotency-Key: 84d6d8ba-unique-for-this-operation

{"partitionKey":"device-42","document":{"temperature":23}}
```

The optional explicit `partitionKey` takes precedence. Otherwise the configured shard-key field is extracted from the document (non-empty string or number). If the configured field is `id` and absent, the record URL key is used. Use string partition keys for a stable representation across languages. Partition keys cannot change after the record exists. Every write must go through Pollybase; direct edits to managed tables bypass its consistency protocol.

`GET /records/event-001` returns the committed document, its opaque string `version`, its bucket, and an ETag. Send that ETag in `If-Match` on a subsequent write to reject lost updates. `DELETE` uses the same idempotency header and publishes a tombstone. Retrying an uncertain write with the **same body, conditions, and idempotency key** resolves the original committed operation; reusing a key with different request content is rejected. Success is returned only after the control-plane commit. Temporary member failures return an error, not a successful partial write.

`GET /records?partitionKey=device-42&limit=50&cursor=LAST_KEY` lists record keys and `nextCursor`. Limit is 1–100. Fetch documents by key. Listing is explicitly **not a multi-record snapshot**. Documents are JSON objects, with a bounded request body; record keys and partition keys are limited to 256 bytes. There is no SQL query endpoint in this implementation. `POST /query` accepts `{ "partitionKey": "device-42", "where": { "status": "active" }, "limit": 25, "cursor": "" }` and returns documents, `nextCursor`, and a scanned count. Filters are top-level scalar equality only (strings, exact decimal numbers, booleans, or null), with at most eight filters. Each call examines at most 256 candidate keys; a page may contain fewer than the requested number of matches and still return a continuation cursor. The query is not a multi-record snapshot.

Programmatic bearer-token clients can call the Next.js proxy without an Origin header. Cookie-authenticated browser writes retain the same-origin check. Browser requests declaring a foreign origin are rejected even if they include a bearer token.

## Placement and online movement

A versioned rendezvous hash assigns fixed virtual buckets to stable database IDs. Adding a member changes only the necessary primary placements. A primary and its mirror targets never use the same database identity. Database identity alone does **not** prove separate physical servers, zones, or providers; the UI reports failure domains as unverified.

The control database stores each bucket's active owners separately from pending targets. Reads never recalculate ownership from the newest database list.

```mermaid
flowchart LR
  A[Active owner map] --> B[Persist pending targets]
  B --> C[Copy committed immutable versions]
  C --> D[Verify copied bytes and versions]
  D --> E[Brief bucket write fence]
  E --> F[Atomically switch active owners]
  F --> G[Retain old copies for one hour]
  G --> H[Delete retired bucket copies]
```

While copying, new writes must persist to the union of old owners and pending targets. The control-plane record version is published only after all required immutable copies exist. The short cutover lock waits for in-flight writes/readers, then atomically changes the active owner list. A concurrent old-version copy cannot overwrite a newer version: versions have separate remote primary keys and conflicting bytes for an existing version are rejected.

Worker leases, bucket progress, ownership, and cleanup state are persistent. A restarted worker resumes from its cursor. Failed/expired copy attempts cannot cut over ownership. Source copies are retained for an hour after cutover, and cleanup refuses to delete an active owner. Removing a member from the UI first redistributes its buckets; its registration remains protected until retired-copy cleanup releases it. Another membership change is blocked until the prior copy and retirement cycle completes.

## Mirroring and durability limits

The default is two total copies (primary plus mirror). This is RAID-inspired mirroring, **not parity RAID or erasure coding**. With two databases and two copies, both databases hold every record: this provides a second copy but no aggregate storage gain. Add a third or more database to gain capacity while maintaining two copies. A one-copy configuration gains capacity with two databases but cannot recover a lost database's records from a mirror.

Writes require every configured/pending copy to persist. An unavailable required member blocks writes to affected buckets; this deliberately favors a precise committed-version contract over degraded write availability. Reads query the configured copies concurrently and accept a result only when its version and payload checksum match the committed catalog entry. A slow primary does not consume the mirror read budget. No stale fallback is returned. PostgreSQL synchronous commit is requested for remote writes and control-plane publication. This does not establish provider-level synchronous replication, independent failure domains, or a backup system.

Use continuous backups for metadata and member databases and test coordinated recovery. Acknowledged durability depends on those databases and their underlying storage honoring their commit guarantees. There is no automatic control-plane failover, provider provisioning, quorum-based degraded writes, repair of arbitrary external mutations, or autonomous replacement of a failed physical database. Replace a failed member using a new verified database identity and the membership/rebalance workflow.

## Storage history and operational bounds

Superseded versions of known keys are compacted after a 24-hour grace under the same metadata locks as writes. Retired whole-bucket copies are removed after the one-hour cutover grace. Failed first writes can leave invisible orphan versions for never-committed keys; those require operator reconciliation and are not automatically removed. Idempotency records and tombstone metadata are retained. Monitor growth and plan retention/maintenance before sustained production traffic.

The current gateway is bounded to six in-flight requests per process, 64 cached connection pools with two connections each, at most 16 members and 16 live collections per cluster, and one background worker per Go process. Reads and writes use central metadata locks and are single-record operations. Throughput and cross-region latency must be benchmarked for the intended workload. These are explicit initial service bounds, not a general distributed SQL engine.

## Verification

Run `go test ./...` from `backend` with `TEST_DATABASE_URL` pointing to an authorized disposable-capable local PostgreSQL test server. The integration suite creates isolated metadata schemas, disposable database members, and a local verified TLS fixture, then removes them. Tests cover redistribution, exact-version reads, retries, source-copy/write races, mirror outages, corruption rejection, tombstones, cleanup, duplicate physical identities, and API-key scope isolation. No customer database credentials or environment files are read by the tests.

The managed API does not silently replace relational tables. Its optional importer copies an eligible user table with a supported single-column text, UUID, or integer primary key using a read-only repeatable-read snapshot. RLS tables are rejected for automatic import. Import progress and worker leases are persisted. In snapshot mode, client records/query/membership calls are blocked until every row has been copied and verified; failed snapshot imports require a fresh collection/import. Online mode serves the original table instead, as described below. No source rows are removed. Source schema constraints and triggers are not converted into document-API validation. In snapshot mode, direct source writes made after the snapshot are not synchronized: switch all future writes for the imported collection to Pollybase and separately plan a final source-write cutover if applications are still writing to the old table. PostgreSQL documents replica-identity requirements for updates/deletes and restrictions around schema/sequence replication: [publication identity](https://www.postgresql.org/docs/current/logical-replication-publication.html), [logical replication restrictions](https://www.postgresql.org/docs/17/logical-replication-restrictions.html).

## Local development

The default UI uses the Pollybase API and ordinary registered PostgreSQL databases. The native Citus panel and native SQL worker are no longer part of this flow. The source-table import worker starts with the Go service alongside the record rebalance worker. No Citus or Docker database stack is required.

The live-runtime integration test imports 64 existing rows, queries and updates them through the API, adds a third ordinary PostgreSQL database, and verifies redistribution and source preservation. Test fixtures are isolated and removed afterward.

## Online migration of an existing table

Choose **Online** in the import form and confirm the source capture/write fence. The source role needs table ownership, DML privileges, and permission to create the managed schema, functions, tables, and triggers. This initial adapter only accepts plain, standalone tables with a supported single-column primary key, no inheritance/partition relationships, rewrite rules, nondeterministic collations, RLS, foreign keys (incoming or outgoing), custom triggers, generated columns, or GENERATED ALWAYS identity columns. The shard column must be NOT NULL text, varchar, UUID, or a supported integer. No source DDL, trigger disabling, replication-role bypass, or privileged manual changes are supported during migration. Relational constraints are not converted into document validation after cutover.

The initial ownership pointer is **collection-wide**: queued → copying → catching_up → awaiting_cutover → fenced → managed. Once captureReady is true, Pollybase GET, list, scalar-equality query, PUT, and DELETE operate on the source. Existing provider traffic can keep writing during copying because row changes and journal entries commit in the same source transaction. Switch every application to Pollybase **before cutover**; the old provider API is not intercepted and will fail writes once fenced. During source ownership, PUT must supply every source column, the primary key must match the URL, and primary/shard keys are immutable (including delete/reinsert). ETags are opaque source versions; after switching, refresh a source version on a 409 response.

A repeatable-read snapshot fills the destination without overwriting any newer committed target revision. Replay uses source-side transaction advisory locks, per-record source revisions, immutable destination writes, and transactional applied flags. Repeated/out-of-order journal processing cannot regress a target. Deleted records get tombstones; aborted source transactions leave neither rows nor journal entries. Idempotency receipts are copied before activation so retrying an acknowledged source write after cutover cannot overwrite a newer managed write.

Copying never switches owners automatically. After every application uses Pollybase, confirm **Switch to managed shards** in the UI (POST /api/clusters/CLUSTER/sharding/COLLECTION/import/cutover with {"confirmTraffic":true}, requiring cluster:orchestrate for cluster keys). Until that confirmation, the worker keeps draining the journal and leaves the source writable.

Cutover takes an exclusive update lock on the source routing row, waiting for source DML transactions that hold shared locks. The durable fence rejects subsequent source mutations and TRUNCATE. The worker drains the remaining events and receipts, rechecks the source relation under a relation lock, and atomically marks the control-plane route managed. Initial trigger installation also needs a short source DML lock. These follow PostgreSQL's [row/table locking semantics](https://www.postgresql.org/docs/current/explicit-locking.html) and [transactional trigger behavior](https://www.postgresql.org/docs/current/sql-createtrigger.html).

This does not promise zero downtime: gateway writes wait up to eight seconds during cutover and return retryable 503 errors if recovery takes longer. Reads keep using the retained source until activation. Worker failures leave the current owner authoritative; expired online leases are retried. A durable fence is resumed after restart, rather than exposing partial managed data or reopening source writes unsafely. Permanent source/target errors require operator repair. There is no automatic rollback to the source after managed writes begin.

Original source data, capture/fence triggers, the journal, versions, and retry receipts are retained. Automatic journal/source cleanup is not implemented; monitor storage. Do not drop or modify these objects manually during migration. Source copy/replay must catch up with the write workload before confirmed cutover; throughput has not been production benchmarked. Existing per-bucket membership redistribution is available after initial migration finishes.

The real-PostgreSQL integration fixture exercises source reads/queries/writes while copying, simultaneous API and direct changes, deletes, rollback, rejected key changes/TRUNCATE, replay retries, a simulated stopped worker after fencing, guarded resumption, and retry receipts across the switch. All fixtures are disposable; customer databases are not migrated by tests.


### Dashboard synchronization and overload recovery

Policies and Topology use the same saved graph, including policy IDs. Both views reload it every five seconds while visible and on focus/reconnection. Background responses cannot replace a newer revision or overwrite an open editor/active drag. Creating a policy does not automatically migrate arbitrary tables: collection/source-table activation remains explicit.

The gateway admits at most six simultaneous sharding operations per backend process; excess requests return HTTP 429 with `Retry-After: 1`. Callers must retry 429 and transient 503 responses with exponential backoff and jitter, retaining the same Idempotency-Key and identical request body. A timeout or browser close is an unknown outcome, not proof that a write was rolled back. Retry the original key to retrieve its durable receipt. These limits are per process, not a distributed throughput guarantee.

Control transactions bound lock waits to five seconds and individual statements to thirty seconds. A failed or canceled transaction rolls back its control changes. Online migration uses durable capture/checkpoints and expired worker leases; a canceled worker can resume, including after the source fence. Closing the dashboard does not cancel the backend migration. Snapshot imports have different recovery limits: interrupted snapshots may need review and a fresh import. No general cancel-and-rollback operation is promised after managed writes begin.

Concurrent retry tests check that 32 requests sharing an existing idempotency key return the same receipt (or retryable overload) and leave the logical record/version unchanged. Migration tests additionally cover interrupted copying, concurrent reads/writes, deletes, and resuming a durable online cutover fence. Physical replica versions and temporarily retained old copies can exist intentionally; they are distinct from duplicate logical API records. These tests do not establish production capacity or guarantee availability during database outages.


### Deleting a topology policy

Scissors opens a custom confirmation dialog; its delete action appears only after status verification. Deleting a topology policy removes its card and connections and deactivates the associated collection. It disappears from Policies and runtime listings. Collection-scoped routing, migration, inspection, and membership endpoints return HTTP 410. Workers do not claim new import, rebalance, or retired-copy-cleanup jobs for a deleted policy. Work already in flight may finish its current transaction or batch.

Physical records, ownership metadata, and idempotency receipts are preserved; deletion does not restore the original source table, undo an online source-write fence, or erase database records. The UI does not offer shard management for a deleted policy. Restoring service requires an explicit recovery workflow; creating an unrelated policy does not adopt old records automatically.


### Local topology drafts

Add policies, draft-card movement, and draft wiring update browser-tab draft state only. Session storage retains these unsubmitted edits across refreshes in that tab. No policy is created in PostgreSQL until Save policy is explicitly submitted with valid connections. Incomplete settings can be kept as a local draft. Saved policies and later edits to their graph use the backend PostgreSQL topology API.

For compatibility, the Topology loader moves drafts persisted by the earlier implementation into tab draft storage before removing only those draft entries from the server graph using its revision check. It does not remove configured policies or database records. Drafts are excluded from the Policies page and cannot activate live collections. Source and target dropdowns offer wired databases only and float above the form.
