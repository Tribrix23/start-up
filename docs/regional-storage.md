# Regional PollyDB storage

One login, dashboard, control database and set of background workers manage multiple regional PollyDB stores. The control plane owns account identities, sessions, cluster metadata and global plan reservations. Opt-in local APIs receive region-scoped permission snapshots and report usage asynchronously. Customer records and custom table contents for a remote-region cluster live in that region's PostgreSQL store. By default requests pass through the primary control API. See [regional API rollout](regional-api.md) for routing data requests to a local gateway.

No AWS resources are created by this implementation. A stopped Singapore instance can remain stopped. With no registered stores, behavior is single-region as before. Do not run a second complete Pollybase deployment against the Tokyo control database.

## Prepare a store when ready

For the test environment, PostgreSQL can run on the existing Singapore EC2's encrypted disk. This shares its CPU and disk, has one failure point, and needs independent off-host backups. RDS is optional. Install and maintain PostgreSQL, configure TLS with a certificate whose SAN matches its stable hostname, and use a dedicated empty database and owner login. Restrict PostgreSQL network access to the control plane's egress address or a private connection. Do not publish port 5432 to everyone. Revalidate egress rules and DNS after changing EC2 public IPs.

Use verified TLS even for a self-hosted store: install the issuing CA on the control plane. Generate one UUID storage identity per regional database, retain it with its backups, and never reuse it for a different empty database. The operator must verify actual AWS placement: the code verifies a provisioned database's identity, not the geographic location of a hostname.

Build the updated backend image off-host. On a trusted administration machine, set these private runtime values for a one-time initialization:

```text
DATABASE_URL=postgresql://OWNER:URL_ENCODED_PASSWORD@STORE_HOST/DATABASE?sslmode=verify-full&sslrootcert=/regional/store-ca.pem
POLLYBASE_REGION=ap-southeast-1
POLLYBASE_STORAGE_ID=YOUR_UNIQUE_STORAGE_UUID
```

Run the backend binary with `init-region-store`, or run the backend image with that argument, the secret env file, and its CA mounted at the matching absolute path. This creates only the regional storage schema. It does not start a web service or any background workers. It refuses a database containing the account schema, and refuses to change an initialized store's region or identity. Use the same PostgreSQL owner for initialization and control-plane access; it needs permission to create the private tenant tables. Never share that login with customers.

## Register stores on the primary deployment

Use `deploy/regions.example.json` as a template. On Tokyo, install the real configuration as `/etc/pollybase/regional/stores.json`; this file contains secrets and must not be committed or shared in chat. Each entry specifies a region code, its initialized storage UUID, and its verified-TLS PostgreSQL connection URL. All registered regions are currently available to all account plans; existing account quotas still apply globally. Up to 16 additional regions are supported, with one store per region and a four-connection pool per store. More hosts within one region require a PostgreSQL HA endpoint rather than duplicate entries.

The Compose deployment mounts `/etc/pollybase/regional` read-only at `/regional` for the Go API. Create that directory with owner `root:65532`, mode `0750`; use `root:65532`, mode `0640` for `stores.json`. Mount CA files there too and make them readable by container UID/GID 65532. On non-container deployments use paths readable only by the service account and administrator.

Add this to the primary **api.env**, preserving all existing values and encryption keys:

```text
POLLYBASE_REGION_STORES_FILE=/regional/stores.json
```

Keep `POLLYBASE_REGION=ap-northeast-1` on the Tokyo control service. Do not change `DATABASE_URL` on the control plane to Singapore. The control database is durably bound to its initial control region; a mismatched restart fails before legacy region backfills.

Run the backend with `check-region-stores`, using the primary region and the configuration-file environment variable, before restarting the API. It prints only region readiness, never URLs or credentials, and makes no schema or customer-data changes. Exit status 1 means at least one store is unavailable or has the wrong identity. Restart the primary backend with the new image and Compose configuration. No frontend code change is required: its region picker already consumes `/api/regions`.

Only stores with a matching region, UUID and schema version are advertised. Stopped stores do not prevent the primary API from starting. They disappear from new-cluster choices; existing cluster metadata remains visible. Their reads, writes, resize and connectivity checks fail closed. The service does not silently use Tokyo for them. Restarting the same store with its data intact restores access.

## Operations and failure behavior

New partitions reserve capacity centrally before data is written. The regional transaction enforces that capacity and tenant isolation locally. Global account locks serialize allocation changes with regional data operations. Growth is reserved centrally before being made writable remotely; shrink checks actual regional usage first. Remote commits happen before central usage telemetry is reconciled. A lost acknowledgement returns an error rather than retrying a write automatically. Read current state before retrying an uncertain mutation. Telemetry can be stale following an interrupted commit, but that does not create additional reserved capacity. A later successful operation reconciles it.

The control catalog records when a regional partition has been provisioned. If that regional partition later disappears, reads and writes refuse to recreate it as empty. Restore the store from its backups instead. This implementation does not migrate existing Tokyo partitions to another region or reconstruct missing data.

Disconnecting a partition, deleting a cluster or deleting its owner queues a durable remote-deletion tombstone in the same control transaction. The primary worker retries regional cleanup every 30 seconds, including after a region restarts. Until cleanup succeeds, deleted data can remain on an offline disk but is inaccessible through the control API. Do not remove a store's configuration or destroy its disk until outstanding tombstones have drained. Keep the primary worker running to process cleanup. Physical deletion of cloud snapshots and external backups follows their own retention policy.

Built-in managed backup storage remains local to the control plane. For remote-region clusters it is explicitly rejected, so a regional backup cannot silently land in Tokyo. Choose explicit external backup storage and verify its location/retention; PollyDB record snapshots and restores use the regional store. New partition snapshots include JSON records and supported custom-table definitions/rows; older snapshots remain records-only. Unsupported defaults or constraints require a full PostgreSQL backup. See recovery-rehearsal.md for coverage and recovery acceptance. Full regional managed backup storage and automatic cross-region failover are not implemented.

## Local verification

`TestRegionalStorageLive` launches two disposable TLS PostgreSQL processes using `TEST_REPLICATION_POSTGRES_BIN`. It does not use application credentials, existing application databases, or AWS. Run from `backend`:

```powershell
$env:TEST_REPLICATION_POSTGRES_BIN='C:/Program Files/PostgreSQL/19/bin'
go test -run '^TestRegional' -v .
```

The test checks physical record/catalog separation between databases, shared authentication, table SQL, global quota enforcement, identity mismatch/outage behavior and deferred deletion. Run the remaining backend tests with `go test ./...`. Actual AWS networking, PostgreSQL TLS certificates, persistent storage and recovery must still be verified when provisioning a real store.
