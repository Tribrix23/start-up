# Backups & Recovery

Users choose Pollybase managed storage or their own connected PostgreSQL,
Supabase or Neon database. Restores publish a verified copy in a new schema.
Jobs and progress survive application restarts.

On a **Verified** backup, **Export SQL** downloads an unencrypted PostgreSQL
snapshot up to 3 MiB of generated SQL. For larger snapshots, restore to a
new schema in an independently controlled PostgreSQL database. See the
[exit procedure](gateway-operations-and-exit.md#move-an-application-off-the-gateway)
for sharded families, verification and writer handoff.

## Storage and allowances

| Plan | Shared managed storage | Retained backups |
| --- | --- | --- |
| Developer | 1.5 GB | 1 |
| Pro | 3 GB | 1 |
| Business Basic | 6 GB | 2 |
| Business Pro | 12 GB | 4 |
| Enterprise | 24 GB default / custom | 20 default / custom |

This allowance is shared with built-in Pollybase databases in PollyDB. Database allocations reserve their full capacity; only the remaining allowance is available for private backups. See [Pollybase storage](pollybase-storage.md).

MB/GB are decimal. Backup usage counts compressed, encrypted payload bytes, including
chunk authentication overhead, across all clusters belonging to an account.
PostgreSQL indexes, WAL and physical storage overhead are not customer usage.
Administrators can override backup_limit and backup_storage_bytes on the
pollybase_subscriptions table. Active snapshots reserve retention slots. Managed
chunks consume byte allowance atomically under an account lock. Failed partial
uploads are removed when storage is accessible; otherwise they remain metered
until deleted. Ready backups are never automatically replaced. Restores remain
available after downgrade, even when usage exceeds the new allowance.

Managed archives live in pollybase_backup_chunks in the control database.
Composite ownership foreign keys, explicit tenant predicates and forced RLS
isolate each account. Transactions set a local owner context, which does not
persist on reused connections. This is logical isolation in a shared database,
not a separate instance per user. Customers do not receive SQL access to this
service database; the backend retains privileged access.

Own-provider backups use a separate connected PostgreSQL database in the same
workspace. The worker creates pollybase_backup_vault.chunks, revokes PUBLIC
access, enables forced owner RLS, and encrypts chunks with the same owner scope.
The connection needs permission to create the vault schema and manage its table
and policy. Bytes do not consume the managed allowance; retention limits still
apply and the provider charges for storage. Choose an independent database for
recovery. An undeleted backup prevents disconnecting its storage connection.
This workflow does not upload to S3 or other object storage.

## Encryption and durability

The existing AES-GCM implementation encrypts streamed 1 MiB compressed chunks
with fresh nonces. Associated data binds account, cluster, backup, sequence and
completion flag. An authenticated final frame is required. Gzip/JSON streams
without buffering the whole archive. Schema, row counts and content are verified
before publishing the artifact. An unverified completed archive is preserved
for investigation rather than automatically overwritten.

Preserve the active DATABASE_ENCRYPTION_KEY and every historical key ID and value
required by retained artifacts. [Rotating catalog credentials](gateway-safeguards.md#credential-rotation)
leaves archived ciphertext unchanged. Independently protect the control database.
Losing the key prevents decryption. Managed archives share the control database's
failure domain; replicate and independently back up this database for disaster
recovery. External archives still require Pollybase's key and job metadata.

Legacy filesystem artifacts retain their original reader. Keep BACKUP_STORAGE_DIR
and its persistent volume while any remain. New archives do not need a filesystem
volume. Hourly cleanup only removes UUID-named legacy files with absent/deleted
metadata. Managed chunks cascade with their owning jobs. Explicitly delete
external archives before removing their owning cluster.

## Scope and restore

Snapshots read up to 16 eligible standalone public tables in one consistent,
read-only, repeatable-read transaction. Supported built-in types, defaults and
primary keys are included. Secondary indexes, grants and provider settings are
excluded. Managed shard projections, foreign keys/check/unique constraints,
custom triggers, RLS, generated/identity columns and unsupported types/defaults
remain blocked with an explanation. This is not a full-database, scheduled or
point-in-time backup.

Service bounds: 8 GiB encoded snapshot/archive, 8 MiB per row, and a 30-minute
creation/restore deadline. Plan byte quotas also apply. Legacy file archives
retain their original 64 MiB compressed read limit.

Restores create a new schema and all selected tables in one transaction, verify
row counts/content before commit, and preserve existing tables and routing.
A schema comment identifies committed work so retry can recover a lost commit
acknowledgement without duplicate inserts. Do not edit a schema while restore
is unfinished. Confirmed deletion waits for active restores using that backup.

## Verification

Point TEST_DATABASE_URL at a disposable PostgreSQL instance, never production.
Run `go test -run TestOperationsLive -v .` from backend. The fixture creates and
removes its own databases. Coverage includes legacy recovery, both vault types,
multiple streamed chunks, restore after source removal, byte accounting,
free-plan access, quota rejection/cleanup, cross-account access, RLS with a
nonprivileged role, provider disconnect protection, missing completion frames,
destination protection and lost-commit recovery.
