# Gateway operations and independent PostgreSQL access

## Release and verify

1. Keep an independent control database backup and the keys needed to reopen existing archives. Apply the bundled control migration before starting new serving or worker processes. It adds event traces, request IDs on provider receipts and indexes for pending work.
2. Deploy the matching dashboard and gateway together. Check readiness, make a test request and find its `X-Pollybase-Request-ID` in **Logs & Alerts → Logs**. Check that the details include checkout timing. Older events can have empty trace fields.
3. Rehearse against disposable providers before exposing production traffic. Keep the previous application release available and retain the additive columns on rollback.

## Troubleshoot a slow or failed request

The summary covers logged HTTP events matching the current time window and filters. The 95th percentile is the duration at or below which 95% of those requests finished. Quiet polling, pre-authentication rejections, dropped log batches and work outside the gateway can be absent. Use an independent uptime check and provider metrics as well.

| Signal | What to check |
| --- | --- |
| 429 or high admission wait | Reduce simultaneous calls, respect Retry-After and inspect slow requests. Check active compute before increasing capacity. |
| Checkout capacity | Look for long-held connections, provider limits and other gateways using the same allowance. |
| Unavailable or cooldown | Match the connection ID to the affected database. Check provider availability, TLS, networking and credential rotation. |
| Server errors without a checkout issue | Look up the request ID, route, database health and control service. A successful checkout only establishes access to a connection. |
| Unconfirmed provider write | Check the destination by stable record ID. Keep the payload, key and original request ID together. Escalate ambiguous results for reconciliation. |
| Unfinished related write | Check the oldest job ID, its state and attempt count, worker health and every participant. Follow the [coordinator procedure](atomic-coordinator.md). |

Recovery notices cover the entire cluster at the latest successful refresh, regardless of log filters. They show incomplete work older than 30 seconds. An older receipt may have no request ID. A missing warning alone cannot prove a write succeeded. Never clear a receipt, force a commit or switch writers based solely on log output.

The gateway allows up to 12 active or waiting compute requests from one authenticated account per process, across clusters. Cluster compute and Table API limits still apply. The process-wide admission ceiling and pre-authentication work remain shared. Each credential-scoped PostgreSQL pool pauses after three connection failures. One probe is allowed after 2 seconds. If it fails the delay doubles up to 30 seconds. Capacity contention and caller cancellations do not trip the circuit. A successful checkout resets the delay. Checkout time sums concurrent attempts and can exceed elapsed request time.

## Move an application off the gateway

Use a test destination first. Keep provider credentials, independent backups and these instructions accessible outside the gateway. Creating a new export requires a working service, accessible storage and the corresponding keys. An existing SQL download can be imported independently.

### Choose the source of truth

| Current data | Source for the handoff |
| --- | --- |
| Ordinary PostgreSQL tables | Use a native provider backup for full schema fidelity, or select eligible public tables in Backups. |
| Replicated tables | Export the authoritative writer. If using a replica, verify a successful refresh after the final write and compare its contents to the writer. |
| Sharded tables | Choose **Use [policy name] · all members** in the backup table picker. Include referenced parent tables and every child the app needs. |
| PollyDB | Back up the partition's records and eligible custom tables. For a partition containing shard runtime data, use the policy workflow or operator recovery. |
| MongoDB | Use the provider's native export and restore process. The SQL exporter handles PostgreSQL data only. |

A policy snapshot reads the committed logical versions across members. A live key with two physical copies produces one destination row. A deleted key contributes none. A shared reference table must agree across members. Compare the result with logical counts for each table. Summing physical rows also counts mirrors and pending cleanup.

### Freeze and copy

1. Stop application writers, scheduled jobs and direct provider writes. Keep the original data intact and readable where supported. Wait for pending requests, prepared transactions, related writes and shard movement to settle. Resolve uncertain outcomes with the operator before proceeding.
2. Record a per-table baseline of row counts, keys, representative values and parent relationships. Save the application's schema migrations and access rules independently. Create a fresh snapshot after draining writers. Wait for **Verified**.
3. For up to 3 MiB of generated SQL choose **Export SQL**. The file is unencrypted and includes customer data. Store it privately. The download checks the archive, row counts, checksums and manifest before returning SQL. Import once into an empty PostgreSQL database using a configured service with the appropriate permissions.

```sh
psql -X -v ON_ERROR_STOP=1 --dbname="service=exit_target" --file=pollybase-snapshot.sql
```

Rename the downloaded file to match the command or supply its actual name. The script creates a fresh `pollybase_export` schema in one transaction. It refuses to reuse an existing schema. Each table has an expected row count. Review column types, primary keys, nullability, supported unique constraints and foreign keys. Reapply required defaults, sequences, checks, secondary indexes, triggers, grants and row access rules from independently controlled migrations before switching. Use PostgreSQL 15 or later for unique constraints with NULLS NOT DISTINCT.

For larger eligible snapshots choose **Restore** and specify a new schema such as `exit_copy` on an independently controlled PostgreSQL connection. Wait for verification. If an older PollyDB backup fails content verification because its timestamps used a different time zone, keep the original artifact. Create a fresh snapshot with the updated worker when the source is available. Otherwise restore into an empty PollyDB partition first, verify it, then take a new snapshot. Keep a native dump of the verified PostgreSQL schema if needed.

```sh
pg_dump --dbname="service=exit_target" --schema=exit_copy --format=custom --file=exit-copy.dump
```

### Reconcile and switch writers

Compare every table against the frozen baseline. Substitute the restored schema and your actual identifiers in these example checks. Both counts for items should match the recorded number of unique live items. The last query should return zero.

```sql
SELECT count(*), count(DISTINCT id) FROM pollybase_export.items;
SELECT count(*) FROM pollybase_export.categories;
SELECT count(*) FROM pollybase_export.items i
LEFT JOIN pollybase_export.categories c ON c.id = i.category_id
WHERE i.category_id IS NOT NULL AND c.id IS NULL;
```

Compare exact key sets and typed values, including large numbers, nulls and dates. Point a test application at the independent database with a restricted provider role. Exercise reads, writes, deletes and constraint failures against the new schema. Confirm the app can run with gateway access disabled. Remove test data and repeat the baseline checks.

Switch one writer at a time with the old path fenced. If verification fails before new commits, revert the configuration and reopen only the original writer. After new commits, stop both paths, capture and reconcile the delta and verify both copies before any rollback. Keep the original snapshots until the recovery window closes. Revoke unused access once the handoff is complete.

## Evidence still needed

The local drills use disposable PostgreSQL databases. Run the same checks under sustained load across deployed hosts, including a failed worker and unavailable provider. Measure unaffected customer latency and errors against a defined service target. Test paging independently of the dashboard. Rehearse a full application cutover and rollback from independently stored artifacts after losing the original host.
