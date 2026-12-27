# Gateway safeguards and recovery

## Release gates

Build the private backend release from the workspace that contains the Go sources. The Git checkout alone excludes the backend and deployment files. Keep the archive private. Use an isolated environment with two accounts and disposable provider data for the first rehearsal.

1. Back up the control store, provider state and retained artifacts. Confirm the existing encryption key can be retrieved independently of this server. Keep the current writer key unchanged during the software update.
2. Run the matching control migration once before starting separate serving and worker processes. The combined process migrates on startup. The migration adds `pollybase_table_receipts` and `pollybase_shard_requests.gateway_fingerprint` in the control database. The ordinary provider tables need no receipt columns.
3. Upgrade **all** gateways and workers. Drain older targets before relying on duplicate suppression or introducing a named writer. An older instance can bypass new receipt checks and cannot read named envelopes. Reconcile outstanding writes from before the upgrade separately.
4. Run the verification command below, then check gateway readiness and an authenticated read on each host. Verify pending operations before accepting traffic following a restore.

### Tenant checks

Use a browser session, a personal token and a cluster key in separate requests. Test an authorized operation first, then change just the cluster or nested resource identifier to one belonging to the other account. Capture status, request ID and an assertion on the response. Omit credentials and customer row contents.

| Check | Expected result |
| --- | --- |
| Browser requests another owner's cluster, databases, topology, policy, logs, jobs, gateway records or backups | Missing resource response and no mutation |
| Correct cluster with a foreign nested key or connection ID | No cross-account access even with valid parent access |
| Personal token reads a record named after another resource, such as `replication` | The gateway route determines the required scope |
| Cluster key uses a different cluster, a revoked grant or a read scope for a write | Denied on each instance before executing the operation |
| Paused cluster or caller outside the allowed network | Data access blocked. Verify the owner can still repair network settings and resume the cluster |

Repeat with the actual deployment roles, worker jobs, administrative routes and each supported provider. A passing handler test cannot establish the privileges of the deployed database roles.

## Credential rotation

Keep each independent 32-byte key in a restricted secret store recoverable without the gateway host. Back up the mapping from key ID to secret version. Never reuse an ID for different key material. Inject configuration into the API and workers through the protected runtime environment. Exclude secrets from release archives, command lines, terminal output and tickets.

| Variable | Meaning |
| --- | --- |
| `DATABASE_ENCRYPTION_KEY` | Active key as 64 hexadecimal characters |
| `DATABASE_ENCRYPTION_KEY_ID` | Active ID, 1–16 letters, digits, underscores or hyphens. Omit for the original `legacy` format |
| `DATABASE_DECRYPTION_KEYS` | Optional comma-separated read keys, formatted as `legacy=<old hex>,blue=<older hex>` without spaces. Exclude the active key. Duplicate IDs or material fail validation |

Commands below use the release root and the API image. Set `RELEASE` to the built tag and `CONFIG_DIR` to the protected configuration directory before running them. Check that the API environment points to the intended control store. Maintenance requires a canonical HTTPS `PUBLIC_ORIGIN` and a PostgreSQL `DATABASE_URL` with `sslmode=verify-full` and an absolute `sslrootcert` path inside the container. These commands exit without starting workers or performing schema migrations.

1. With the existing key active, verify the catalog. Stop on any error.

   ```sh
   docker compose -p pollybase -f deploy/compose.yaml run --rm --no-deps api verify-credentials
   ```

2. Prepare a fresh named key, for example `green`. Add it to the read keys everywhere while retaining the current writer. Recreate processes so they load the new environment. Validate the same secret versions on every host.
3. Pause credential changes and replication configuration changes. Drain jobs that may save old credential snapshots. Switch the active ID and key together to `green`. Move the previous key into the read set under its original ID, including `legacy` for the first rotation. Recreate every process and verify again.
4. Run one rotation against the shared control store. Check each exit status before proceeding.

   ```sh
   docker compose -p pollybase -f deploy/compose.yaml run --rm --no-deps api rotate-credentials
   docker compose -p pollybase -f deploy/compose.yaml run --rm --no-deps api verify-credentials
   ```

5. Require zero older catalog envelopes. Check an authorized provider read, an isolated PollyDB read and a replication refresh where configured. Resume changes and monitor errors. Keep old keys for all retained backups that depend on them.

Verification decrypts distinct nonempty credentials per cluster across connections, isolated databases, replication sources and targets. It reports counts. It does not test remote passwords. Rotation preflights all clusters and replaces matching ciphertext together within each cluster. Writes to those four catalog tables can wait during a cluster transaction. Lock acquisition times out after three seconds and the command has a 30-minute deadline.

**Interrupted rotation.** Keep both keys and the compatible binary. Earlier clusters may already have committed. Resolve lock contention or missing key versions, verify, and rerun. Already current envelopes are skipped. Never roll back to a legacy-only reader once any named data has been written.

**Host loss.** Fence the failed host before activating a replacement. Restore control metadata, write receipts and provider data to compatible recovery points. Restore the artifact store, CA files, separate application secrets and every required key ID from independent custody. Run verification before starting workers. Check a known record and restore a historical backup in isolation. Reconcile any gap between provider and control recovery points before retrying writes. Rotation leaves archived backups and separate authentication secrets unchanged. Missing keys cannot be reconstructed from ciphertext.

## Write outcomes

Generate one unique `Idempotency-Key` per logical write, using 8–128 visible ASCII characters. Reuse the same target, request, key, filters and precondition on a retry. Pin the database or collection when names overlap. The JavaScript SDK leaves Table API write retries to the caller.

| Operation | Success | Failure or retry |
| --- | --- | --- |
| Keyed PostgreSQL Table API insert, update or delete | Exactly one row affected, provider commit acknowledged and control receipt confirmed. A matching replay on the same eligible route returns the confirmed result | Changed input against a reserved key returns 409. A pending reservation or uncertain commit returns 503 `COMMIT_UNKNOWN`. Check the source before taking further action |
| Unkeyed ordinary write | Provider acknowledged commit | After a timeout or lost response, check the provider. Repeating can apply the effect twice |
| Source table after sharding cutover | A retained provider receipt prevents reuse on the collection route | 409 `WRITE_ROUTE_CHANGED` requires reconciling the source result. Avoid a fresh key until the first outcome is known |
| Sharded insert or conditional edit | The collection records a revision. Updates and deletes require `If-Match` and an idempotency key. A confirmed patch replay can return its original version even after a later change | Retry publication pending with the same request and key. For a version conflict, reload the current record before deciding on a new operation |
| Related tables | The [coordinator](atomic-coordinator.md) uses its durable decision and API visibility barrier | Allow recovery to complete. Use the same key for a retry. Direct SQL can observe an intermediate state |
| Direct SQL, Data Workspace and built-in PollyDB record endpoints | Each path retains its own semantics | Ordinary Table API receipts do not cover these operations. Verify the authoritative state before replaying |

### Investigate uncertain writes

Ordinary PostgreSQL writes reserve a control receipt before executing provider DML. The provider and control database commit independently. A crash between reservation and confirmation can leave a receipt pending even if the provider never ran the statement. An acknowledged write can also be pending if confirmation failed. A retry with that key cannot issue another provider write while the receipt is pending.

Use a restricted control database session to inspect outstanding operations.

```sql
SELECT cluster_id, connection_id, table_name, operation, created_at
FROM pollybase_table_receipts
WHERE NOT committed
ORDER BY created_at;
```

Check whether the request is still running. Compare the original business identifier and expected changes against the authoritative database and audit trail. A missing row alone cannot establish whether an earlier insert committed and was later deleted. Escalate ambiguous results for manual reconciliation. Do not delete receipts to unblock a request. There is no automatic expiry or cross-database rollback. Monitor pending age and total receipt storage. Define and test a retention policy covering retries, migrations and restores before introducing cleanup.
