# Pollybase databases in PollyDB

Choose **Pollybase** on Connect database to allocate built-in storage in the same PollyDB service used by private backups. No additional hosting provider or connection string is needed.

The allowance is shared across the entire account, including all clusters:

`available = plan storage − private backup bytes − Pollybase database allocations`

For example, Developer includes 1.5 GB total. With 100 MB of private backups, the slider permits at most 1,400 MB. Existing database allocations also reduce that maximum. Allocating 200 MB reserves the entire 200 MB, even if the database is empty, so future records have guaranteed allowance. External-provider databases and externally stored backups do not consume this pool. Existing subscription overrides and active/trial status apply.

The creation form only handles database creation and returns to Databases on success. Record management belongs in Data Workspace.

The storage slider uses decimal MB in 1 MB increments and loads the current remaining allowance from the backend. Creation rechecks the allowance and database count inside a transaction, using the same account advisory lock as backup writes. Concurrent requests cannot reserve the same remaining space. A downgrade can leave an account over allowance. PollyDB record reads, writes and SQL queries then return HTTP 423 while the partitions are frozen. Data is retained. Shrinking allocations and deleting records remain available for quota recovery. Access resumes automatically when allocations plus managed backups fit the allowance again.

## Data model and access

This is tenant-scoped JSON record storage inside PollyDB, not a separately provisioned PostgreSQL instance. Each database exposes a fixed `public.records` table with `key`, `document` and `updated_at` columns. **Manage records** in Data Workspace lets users save, replace and delete JSON objects. Data Workspace and the restricted SELECT API can read the table. Custom SQL DDL, external replication/sharding policies and native PostgreSQL connections are not supported for these built-in databases; use an external provider for those features.

No account/session database credentials are copied into customer connections or exposed to clients. Internal connections use the `pollybase` adapter; external database dialers reject it. Queries compile against the virtual records table and execute through a tenant-filtered CTE, with a statement timeout and result limits. Service tables are never part of the customer's SQL catalog. Writes use dedicated parameterized APIs.

Records have composite database/owner foreign keys, forced row-level security, explicit owner predicates, and a transaction-local owner context. The backend still has privileged service access, as it does for backups; this is logical tenant isolation, not physical isolation. Record JSON objects are limited to 1 MiB per request. An AFTER row trigger meters UTF-8 key bytes plus PostgreSQL's canonical JSON text bytes, including on upsert, replacement and deletion. Each database's allocation is enforced transactionally in PostgreSQL. Physical indexes, WAL and PostgreSQL overhead are not billed as record payload usage.

Delete a built-in database from Databases after any policy dependencies have been removed. The existing destructive-action verification applies. Deletion removes its records and releases its allocation atomically; deleting one record frees room inside its existing allocation. Deleting a backup frees its metered bytes for a new allocation.

## API

The dashboard uses authenticated owner-only endpoints under `/api/clusters/<cluster>/managed-databases`. GET returns the shared budget and current allocations; POST accepts `name` and `capacityBytes`. Returned `configured: true` means the native PollyDB adapter is available; it does not imply any external hosting provider.

Application servers use the general cluster gateway with an API key:

| Method | Path | Key scope |
| --- | --- | --- |
| GET | `/v1/databases` | `gateway:read` |
| GET | `/v1/databases/<database>/records` | `gateway:read` |
| GET | `/v1/databases/<database>/records/<key>` | `gateway:read` |
| PUT | `/v1/databases/<database>/records/<key>` | `gateway:write` |
| DELETE | `/v1/databases/<database>/records/<key>` | `gateway:write` |
| POST | `/v1/query` | `gateway:read` |

PUT accepts `{"document":{"name":"Example"}}`; reusing a key replaces its document. List requests accept `limit` (1–100) and `after`; use the returned `next` value as the next cursor. Path keys use letters, numbers, underscores and hyphens. SQL requests accept `{"databaseId":"...","sql":"SELECT * FROM public.records LIMIT 50"}`. Existing cluster ownership, API key expiration/revocation, paused state and network restrictions apply.

The backend applies the storage schema at startup. Restart it when deploying this change. No new environment secrets are required.

## Storage partitions

Each built-in PollyDB database is presented as a named storage partition in the allocation UI. Infrastructure shows owner-scoped account partitions with ordinal labels, names, stored data, available capacity and resize controls. The underlying database identity and record APIs remain unchanged. Partition labels follow creation order among current partitions. Resizing is persisted by the existing ownership-checked settings API and cannot shrink below stored document bytes. Cross-cluster allocations share the same account quota.

## Partition backups and recovery

PollyDB partitions appear in Data Operations backup sources alongside PostgreSQL connections. The source inspector exposes `public.records` with key, document and update timestamp columns. The worker reads an owner-scoped repeatable snapshot and writes it through the existing encrypted, chunked backup vault. Account backup counts and shared storage quotas apply. A frozen account cannot create a new PollyDB snapshot.

Partition artifacts retain the existing version-1 archive format with a `sourceKind: pollydb` manifest marker. Both header and completion marker must agree. Row counts and checksums are verified before the snapshot becomes ready. Existing PostgreSQL backup behavior is retained.

A PollyDB snapshot can restore into an empty ready partition in the same cluster, or the existing PostgreSQL recovery-schema workflow. PostgreSQL table snapshots cannot restore into PollyDB. Partition recovery preserves keys, JSON documents and update timestamps. It never overwrites existing records. Destination capacity and current account allowance are checked. Inserts and the restore commit marker share one transaction, so failed capacity checks roll back all restored records and worker retries after a committed restore are idempotent.

The local HTTP regression test is `node scripts/pollydb-backup-http.cjs`. It uses disposable accounts and partitions to verify inspection, encrypted backup, snapshot independence, restoration, occupied-target rejection and rollback for an undersized destination. It also loads four real Explorer catalogs through the frontend queue while one compute slot is occupied. `node scripts/explorer-read-queue.cjs` checks queue serialization, independent clusters, busy retries, permission errors and cancellation. Read-only Explorer and schema requests share the queue. Mutation requests are not automatically replayed.
