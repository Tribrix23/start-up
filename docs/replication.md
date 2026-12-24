# Continuous PostgreSQL replication

Replication policies now deploy PostgreSQL publications, logical slots and subscriptions. PostgreSQL performs the initial copy and continuously applies subsequent inserts, updates and deletes; the API does not poll or copy each row. The Policies page uses the Sharding management layout and reports persisted worker status.

## Plan enforcement

The pricing source is `lib/pricing/plans.ts`; backend authorization reads the account's active subscription, including its configured topology limit.

| Plan | Active topologies | Native replication features |
| --- | ---: | --- |
| Developer | 1 | Asynchronous, within the same provider |
| Pro | 5 | Asynchronous, synchronous, cross-provider, lag notifications |
| Business Basic | 10 | Inherits Pro replication features |
| Business Pro | 20 | Inherits Pro replication features |
| Enterprise | Subscription-specific | Inherits paid replication features |

Active replication and sharding policy IDs share this topology budget across the account. Multiple replicated tables on one policy consume one topology. Inactive subscriptions cannot start or resume replication. Database registration limits remain enforced by the database connection API. External replicas consume the destination provider's storage, not Pollybase's shared backup/hosted-record allowance. Warehouse synchronization row allowances describe a different feature and do not impose a native replication row quota.

Independent service safety bounds are 32 tables per policy, eight destinations per table, 64 pending deployments per account and 2,000 nonstopped deployments per control database. These are operational safeguards, not additional advertised plan entitlements. Paid plans receive an in-app warning when retained WAL backlog exceeds 64 MiB, at most once per job per hour.

## Requirements and deployment

1. Register direct, verified-TLS PostgreSQL 16+ source and destination connections. Transaction poolers and Pollybase's built-in JSON record store are not native PostgreSQL replication endpoints.
2. Configure the publisher with `wal_level=logical`, sufficient replication slots/senders, and a finite positive `max_slot_wal_keep_size`. Give the publisher role replication and publication permissions. The destination needs subscription creation privileges and available logical replication workers. Provider support and permissions vary; a managed provider may require a different database tier or administrator configuration.
3. In **Topology**, add a Replication policy, connect a publisher and its destinations, choose the mode and save it. Open **Policies → Replication** and select **Replicate a table**. Inspection lists supported tables and explicit blockers. The initial supported subset uses ordinary standalone tables, built-in column types and one primary-key column; unsupported constraints, row-level security, generated columns, triggers and schema features are blocked for explicit preparation rather than silently discarded.
4. Confirm that destinations become read-only and that each destination PostgreSQL server must store the publisher connection credential. An absent destination table is created; an existing destination must be empty and compatible. Existing rows are never overwritten by setup. Logical apply can write while ordinary destination DML and truncation are blocked by guards.
5. The deployment is queued durably. Initial copy, streaming, paused, configuration-required and failure states reflect database checks. Status GET requests read cached metadata; they do not open source database connections. The browser refreshes cached status every five seconds during setup, otherwise every minute while visible.

TLS is verified on both controller connections and native subscriber connections. Native connection strings pin the verified peer address and preserve hostname verification. The default subscriber CA source is PostgreSQL's `system` trust store. If a private CA is required, set `REPLICATION_SUBSCRIBER_CA_FILE` to its absolute path **on every destination PostgreSQL server** and separately configure the controller's existing trusted CA settings. Never disable certificate verification.

## Synchronous mode

Synchronous mode is available on Pro and higher. It requires independent source and destination PostgreSQL instances, administrator access to publisher settings, and suitable network availability.

The UI lists each subscription's application name. Configure `synchronous_standby_names` so every required destination must acknowledge commits, and configure publisher application writers with `synchronous_commit=remote_apply`. Setting this only on the Pollybase controller is insufficient. Until the publisher settings and native standby state are verified, the UI reports **awaiting configuration** and explicitly says synchronous mode is not active. PostgreSQL can block application commits when a required synchronous destination is unavailable; this is part of synchronous replication's availability trade-off.

Before pausing or stopping a synchronous deployment, remove its subscription application names from the publisher's synchronous requirements. Pollybase refuses to disable a still-required follower, including when the publisher cannot be inspected. A plan change never blindly disables synchronous followers. An administrator can always change PostgreSQL settings independently, so operator monitoring remains necessary.

## Pause, recovery and cleanup

Pause disables subscriptions while retaining slots and their WAL; the publisher's finite WAL limit bounds retention. After WAL is lost, replication reports that a new empty replica is needed. It never silently restarts an initial copy into existing data. Stop removes owned subscriptions, slots, publications and destination guards, preserves copied tables/rows, and clears stored credential snapshots after cleanup succeeds. Unreachable servers cause cleanup retries; keep the service running until stop is confirmed.

DDL and sequence state are not continuously replicated. Schema changes, credential rotation and recovery from conflicting destination data require a planned stop, schema/credential preparation and redeployment. Database, policy and cluster removal are blocked while replication cleanup is outstanding. Account deletion can leave durable cleanup work so owned remote resources can still be removed.

## Capacity and operation

The HTTP service caps active handlers at 64 and accepted connections at 512, bounds headers and request times, and returns HTTP 429 with `Retry-After` when busy. Its primary metadata pool is capped at ten connections per process. Replication has two database-advisory-locked worker slots across service replicas and at most one active task per account; queued work is selected fairly by account. Tasks have deadlines, initialize one destination per pass, and back off failures from five seconds to five minutes. Native replication continues inside PostgreSQL independently of status checks.

These controls bound work; they do not guarantee unlimited users or prevent every outage. Native subscriptions also consume provider replication workers, slots, WAL, disk and network capacity. Monitor queue age, PostgreSQL limits, disk/WAL growth, latency, error rate and destination lag. Capacity-test realistic traffic before changing limits or increasing worker concurrency. Each service replica also runs other existing job engines, whose aggregate capacity must be included in deployment sizing.

Restart the Go backend after deploying the new binary; startup applies the idempotent control schema. No changes to customer PostgreSQL server settings are performed automatically. Next development mode reloads the frontend; a production frontend needs its normal rebuild and restart.

## Verification

`backend/replication_test.go` checks plan restrictions, provider classification, synchronous acknowledgement requirements, bounded backoff, and 1,000 concurrent admission attempts. Optional live tests use isolated temporary PostgreSQL instances when `TEST_REPLICATION_POSTGRES_BIN` points to a PostgreSQL binary directory. They exercise initial copy, continuous DML, guards, pause/resume, cleanup, real synchronous commit acknowledgement and safe stop behavior. They do not use registered customer databases.

PostgreSQL references: [CREATE SUBSCRIPTION](https://www.postgresql.org/docs/16/sql-createsubscription.html), [connection parameters](https://www.postgresql.org/docs/16/libpq-connect.html), [TLS verification](https://www.postgresql.org/docs/16/libpq-ssl.html).
## Planned table promotion

Policies → Resilience shows table status. Health checks and read fallback run without a Resilience link. No saved setting authorizes automatic promotion.

1. Schedule downtime for application writes. Verify the destination permissions, constraints, indexes and application dependencies separately. Logical replication copies rows and does not migrate application configuration. Take a backup.
2. Stop writers and select a streaming asynchronous job with exactly one replica. Confirm the destination and type the qualified table name. Promotion requires both databases online and no synchronous standby configuration. Tables with defaults, generated columns, identity columns, foreign keys, inheritance or row security are excluded.
3. Pollybase locks both tables against writes without waiting, verifies their columns and subscription membership, then compares the ordered binary rows using streaming digests. The operation has an eight-second verification and fencing budget. A large or busy table may need a separate migration.
4. A successful comparison allows a statement trigger on the old source to reject normal writes and truncation. The worker then removes the subscription, destination write guards, slot and publication. Wait for **Promoted** before pointing clients to the destination database ID. The original ID still addresses the old table. Rebuild replication separately.

If a request times out, check the job and the source trigger before resuming writes. A crash between the source commit and the control database commit can leave both tables protected. Retry the same handoff if still streaming and the original intent stands. Never enable both writers. Administrative DDL can remove guards, so keep schema changes and other failover tools paused throughout. This workflow cannot promote an unreachable source or replace database-wide failover.

