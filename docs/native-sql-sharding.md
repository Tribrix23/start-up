# Native SQL sharding

## What changes for applications

Native SQL sharding requires a distributed PostgreSQL coordinator. Applications, psql, IDEs and SQL tools connect to that coordinator using a normal PostgreSQL connection URL. Citus then plans ordinary SELECT/INSERT/UPDATE/DELETE statements against distributed tables and routes them to workers. Connecting directly to an original source database or an individual worker is not equivalent to querying the coordinator.

The existing Pollybase JSON record API is a separate mode. Its custom hashing/record protocol does not make unrelated provider SQL connections distributed, and must not be treated as Citus metadata or native SQL storage.

Pollybase now has a native SQL readiness panel under Policies → Sharding. Choose a **registered Citus coordinator** and inspect it. The panel discovers existing application tables, suggests a compatible distribution key, and produces a schema fingerprint. It checks Citus, online-distribution capability, coordinator role, worker count, logical replication, verified worker TLS, table ownership, primary/unique keys, foreign keys, RLS, triggers, partitions and dependent views. Unsupported schemas remain blocked; it never silently drops protections to make distribution succeed.

For an eligible table **already on the coordinator**, the reviewed action queues `create_distributed_table_concurrently` as a durable background job in the Go service. Citus copies existing table rows, handles concurrent writes and changes the table into a distributed table. There is a brief write fence at cutover. No custom SQL parser or ad hoc SQL fan-out layer is used. The current strict automatic subset excludes foreign-key graphs, RLS, user triggers, partitioned tables, dependent views and incompatible uniqueness; these need an explicit migration design.

The operation runs in autocommit, as required by Citus. Jobs are inspected again before execution. A changed schema/cluster invalidates the reviewed plan. A crashed/expired worker leaves the job in `needs_review`, not automatically replayed: Citus can retain intermediate local metadata after an interrupted online distribution. Inspect the coordinator before retrying. The Recheck coordinator state action resolves uncertainty only when the original native session is gone and the coordinator has a clearly local or distributed table; intermediate Citus metadata remains blocked. Raw provider errors, SQL payloads and secrets are not returned in job status.

## Existing tables on Supabase or another external provider

Registering a normal provider connection does not install Citus or turn it into a worker. If the source provider cannot run the required Citus server extension and configuration, migrate its application schema and data into the Citus deployment first, validate constraints/roles/policies, reconcile live writes and sequences, then switch application connection URLs at cutover.

**This repository does not implement an automatic external-provider database migration, CDC importer, or source-table replacement.** The source is not truncated, renamed, replaced with views, or rewritten by the readiness panel. An export/import must have an explicit table list, consistent snapshot, write-capture or maintenance boundary, integrity checks, and rollback/cutover plan. Arbitrarily changing a live Supabase table into an FDW/view can break constraints, RLS, RPC functions and transaction semantics; that is intentionally not attempted.

If PostgreSQL already runs with Citus and the required workers, its existing eligible tables can be distributed directly. No HTTP record API is required for subsequent SQL queries. Citus still has documented SQL/distribution limitations; this is not a promise that every schema or query is automatically compatible.

## Local development cluster

The `infra/native-sql/compose.dev.yaml` deployment is **development/test only**, not a production HA configuration. It uses the verified official Citus 14.2.0 image pinned to its manifest digest, an isolated Docker network, password authentication, TLS hostname verification, separate volumes, and a coordinator bound to `127.0.0.1:5544`. Workers do not publish host ports. It does not use trust authentication for network connections.

Requirements: Docker Engine/Compose with Linux containers, Go, and approximately 4 GB available RAM. From the repository root:

```sh
npm run sql:up
npm run sql:status
npm run sql:test
npm run sql:add-worker
npm run sql:stop
```

`sql:up` generates development TLS material and a random password under `infra/native-sql/.local`, starts a coordinator and two workers, and registers the workers. It does not print the password or private key. The directory is ignored by Git. Restore the original password file if persistent volumes exist; the script refuses to generate a replacement password against existing volumes. Development certificates expire after 30 days and must be renewed while the cluster is stopped. The development nodes share a development server certificate; production needs proper per-node identities and rotation.

Connect SQL clients to database `postgres`, role `postgres`, host `127.0.0.1`, port `5544`. Read the generated password locally when configuring your client; use `sslmode=verify-full` and the generated `tls/ca.crt`. Do not put a privileged production role in application code. To inspect from inside the coordinator container, use `docker compose -f infra/native-sql/compose.dev.yaml exec coordinator psql -U postgres` with `POLLYBASE_SQL_LOCAL` set to the absolute `.local` path.

When registering this loopback development coordinator with Pollybase, the Go service must trust that development CA via its existing `DATABASE_CA_FILE` setting and allow the loopback target via its existing `DATABASE_ALLOWED_CIDRS=127.0.0.1/32` setting. This is process-level development configuration; no OS trust store is modified. Use publicly trusted certificates or configured private PKI and appropriately restricted network ranges for production.

`sql:test` creates only a uniquely named test schema. It inserts existing rows, distributes the table, verifies row counts and aggregates, registers a third worker, performs concurrent ordinary SQL updates during native rebalance, waits for the engine to finish, verifies rows/updates and third-worker placements, then drops its fixture schema. It leaves cluster volumes and worker registration intact. No script command deletes database volumes. Re-run this on an isolated development cluster with two registered workers; a previously expanded three-worker cluster must be treated as a separate test setup because the test specifically verifies adding the third member.

`DOCKER_BINARY` can select a Docker executable explicitly; on Windows the setup also checks the standard machine-wide and per-user Docker Desktop installation paths, so an already-open Codex session can find a newly installed Docker binary.

The native rebalancer (`citus_rebalance_start` plus status/wait functions) handles existing distributed data when a Citus worker is added. Worker installation, authenticated/TLS connectivity, registration and infrastructure permissions belong to the SQL deployment; ordinary Pollybase provider registrations are not automatically added as Citus workers.

## Production boundary and validation status

The local Docker Desktop Linux-container deployment was started and the native multi-node SQL integration test passed. It converted existing fixture rows through the same native adapter used by background jobs, verified placement on two workers, added a third worker, and verified ordinary SQL reads and concurrent updates through rebalancing. The first run caught a verification bug caused by Citus replacing the original relation OID at cutover; the postcondition now resolves the converted table name, and the full test passed after that correction. Readiness safeguards were also tested against ordinary PostgreSQL. These are development integration results, not production certification or evidence that any external provider database has been migrated.

A production deployment additionally requires coordinator and worker HA, backups/PITR, restore drills, storage sizing, monitoring, PostgreSQL role isolation, certificate management, topology/failure-domain review and a tested schema/data migration. The development compose stack does not provide RAID-like replicas or automatic host failover. Native Citus deployments use PostgreSQL replication/HA infrastructure for that purpose; the separate JSON record API mirror setting does not configure native SQL replication.

References: [Citus DDL and existing coordinator data](https://docs.citusdata.com/en/stable/develop/reference_ddl.html), [online conversion requirements](https://learn.microsoft.com/en-us/postgresql/citus/api-udf?view=citus-14), [native cluster management and rebalance](https://learn.microsoft.com/en-us/postgresql/citus/cluster-management?view=citus-14), [official Docker image repository](https://github.com/citusdata/docker).
