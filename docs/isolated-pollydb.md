# Isolated PollyDB databases on RDS

PollyDB can allocate a PostgreSQL database and a restricted login role for each
partition on an existing PostgreSQL/RDS instance. This does not create another
RDS instance. Database permissions separate customer data; CPU, memory, storage
I/O, instance availability, and administrator access remain shared.

## Operator prerequisites

Use a provisioner connection that can create databases and restricted roles,
assign a database owner, and remove databases and roles. Keep this connection in
the backend's private `api.env`, never a `NEXT_PUBLIC_*` variable, browser bundle,
SDK, or repository. The regular application connection remains `DATABASE_URL`.

Before enabling allocation, audit **all connectable databases on that instance**:

```sql
SELECT d.datname, a.privilege_type
FROM pg_database d,
LATERAL aclexplode(coalesce(d.datacl, acldefault('d', d.datdba))) a
WHERE d.datallowconn AND d.datname <> 'rdsadmin'
  AND a.grantee = 0 AND a.privilege_type = 'CONNECT';
```

For each returned database, grant `CONNECT` explicitly to its legitimate service
roles before revoking it from `PUBLIC`. Review the names and applications first;
this changes who can establish new connections. For example, using your actual
database and service-role names:

```sql
GRANT CONNECT ON DATABASE control_database TO application_role;
REVOKE CONNECT ON DATABASE control_database FROM PUBLIC;
```

Include maintenance databases such as `postgres` and `template1`. The allocator
refuses provisioning while another connectable database grants `PUBLIC CONNECT`.
It does not silently modify existing database ACLs. Do not modify AWS-owned
`rdsadmin`. Rehearse these changes on a disposable instance first.

Set this private backend variable, using the real endpoint and an escaped URL:

```dotenv
POLLYDB_PROVISIONER_DATABASE_URL=postgresql://PROVISIONER:ENCODED_PASSWORD@RDS_ENDPOINT:5432/postgres?sslmode=verify-full&sslrootcert=/certs/rds.pem
```

The existing Compose service reads `api.env` and mounts `/certs/rds.pem`. Keep
the active `DATABASE_ENCRYPTION_KEY`, its ID and all required historical keys backed
up separately. Restricted partition credentials are sealed with these keys in the
control database. Follow the [rotation procedure](gateway-safeguards.md#credential-rotation)
to preserve access across restores.

## New partitions

When the provisioner is configured, newly allocated partitions in the gateway's
own region enter `provisioning`. A worker creates the restricted role and a
database initially closed to connections, removes its `PUBLIC` privileges, then
initializes only the data-plane schema. Account/session tables are never copied.
The connection becomes usable only after ownership and payload verification.
Failed jobs stay fenced and retry; they never fall back to shared storage.

`GET /api/clusters/:cluster/databases` exposes `pollydbIsolation` as `queued`,
`failed`, `ready`, or `shared`. It never returns the provisioner URL or tenant
password. Ready partitions can participate in PostgreSQL table sharding and use
normal public table names. The built-in `records` interface is preserved.

## Existing partitions

For the deployed EC2 service, the private interactive setup helper can verify
administrator access, configure database CONNECT permissions, back up and update
`api.env`, restart the API, and migrate one reviewed partition:

```sh
sudo python3 /home/ubuntu/pollybase/setup-isolated-pollydb.py PARTITION_UUID
```

Run it in an SSH terminal (`ssh -t`). Enter the existing RDS `postgres` password
at its hidden prompt. Do not paste that password into chat or a command argument.
The helper keeps the ordinary application role restricted and writes its result
to root-private `/etc/pollybase/isolated-pollydb-result.json`. No new RDS instance
is created and the provisioned instance size and storage allocation are unchanged.

Configure the provisioner and run the backend binary in the same region, with
the same private environment and encryption key:

```sh
/server isolate-pollydb PARTITION_UUID
```

The backend image uses `/server` as its entrypoint. This operator command
starts no HTTP listener or background workers. It fences the partition, copies
records and supported custom-table definitions and rows, and compares SHA-256
digests of canonical rows before switching its connection. It preserves original
shared rows after cutover. Interrupted provisioning is retryable using the same
command and inventory entry. Keep traffic paused if resolving a failed migration;
do not manually remove inventory rows to force shared-storage fallback.

Unsupported legacy table definitions stop migration before cutover. Remote
regional partitions must use their own region's provisioner; this command refuses
to move their data to the local RDS instance. Reopen and save an existing draft
sharding policy after all its PollyDB members report `ready`.

## Quotas, backups, and removal

The partition budget counts logical row bytes in records, public tables, typed
shard history, staging tables, and retained migration originals. Migration may
need extra reserved capacity. Indexes, WAL, PostgreSQL catalogs, and filesystem
overhead require separate RDS free-space monitoring. Databases on one RDS instance
do not provide independent host recovery or dedicated compute.

Plain partition snapshots support portable records/custom tables. A partition
containing shard-runtime tables refuses that snapshot path rather than producing
an incomplete archive. Use the full RDS backup/recovery procedure for those
partitions and preserve the control database, encryption key, and private backend
configuration together. A successful local test does not prove production RDS
recovery; repeat the isolated recovery rehearsal before relying on it.

Disconnecting an unused partition enqueues durable cleanup. The worker drops its
database and role after the control-plane ownership/dependency checks. Its
inventory-derived database/role names are checked before deletion.

## Verification

`TestIsolatedPollyDB` uses `TEST_ISOLATED_DATABASE_URL` pointing at a disposable
PostgreSQL instance. It creates/removes databases and roles and changes that
instance's `PUBLIC CONNECT` ACLs. **Never run it against production or a shared
development instance.** The test covers populated/empty migration, fencing,
cross-database denial, quota rollback, Explorer creation, mixed table sharding,
and cleanup.
