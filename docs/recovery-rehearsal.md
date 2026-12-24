# Recovery acceptance procedure

## Automated isolated rehearsal

From a trusted Windows development machine with Go and PostgreSQL binaries installed:

```powershell
./deploy/test-recovery.ps1 -PostgresBin 'C:/Program Files/PostgreSQL/19/bin'
```

The script starts two disposable loopback PostgreSQL instances with verified TLS, and never reads application DATABASE_URL, AWS configuration, or production data. It exercises the encrypted partition snapshot writer and reader, schema creation, bigint/numeric/null/array data, sensitive-column metadata, count/manifest validation, transactional rollback, ownership checks, occupied-target rejection and idempotent retries. It then dumps the fixture database, restores into the second instance, and verifies accounts, provider-credential decryption, partition data and encrypted backup artifacts. The fixture encryption key is retained only for this rehearsal.

Evidence is written under `.next/recovery-evidence/<UTC timestamp>/`. Skipped tests fail the acceptance gate. Local timings are not a production RTO or RPO.

## Production recovery gate — still required

The read-only preflight helper is `deploy/rds_recovery_preflight.py`. It requires the official boto3 SDK and a working AWS profile. Supply the independently verified account ID; account and production endpoint mismatches stop the check. It inventories the recovery window and prepares a private target plan without provisioning resources:

```powershell
python ./deploy/rds_recovery_preflight.py --expected-account YOUR_VERIFIED_ACCOUNT_ID --output .next/recovery-evidence/UNIQUE_TIMESTAMP/rds-preflight.json
```

The command explicitly uses Tokyo rather than the profile's default region. Exit status 3 means point-in-time restore readiness was not established. No successful preflight claims a completed recovery. Review the temporary instance/storage charges and target isolation before provisioning; the helper has no mutation mode.

Do not restore over the running Tokyo database, point production traffic at the rehearsal, or start background workers against customer providers.

1. Inventory the production database backup/PITR configuration, latest recoverable timestamp, externally stored backup artifacts, regional stores, exact image versions, deployment configuration, encryption/MFA keys and CA certificates. Verify the operator can retrieve a separately secured copy of the keys. Do not print secrets in evidence or copy them into Git.
2. Provision an isolated recovery destination. Restore an actual production database backup there using the supported database-provider workflow. Keep provider egress blocked and application workers stopped: restored jobs, automations and email settings must not run against customer systems. Never point this rehearsal at the live database or live regional stores.
3. Use a narrowly authorized verification process with read-only access to compare account/catalog counts and selected representative records and custom tables. Verify credential and MFA-secret decryption locally without logging plaintext. Verify a retained encrypted backup can be read. Include every configured regional store and external artifact store; a control-plane backup does not include remote disks.
4. For a write/restore check, use a separate disposable fixture partition in the isolated environment. Verify constraints, quota metering, row counts/content, empty-target protection and retry behavior. Keep copied customer data private. Do not expose the recovery environment to public traffic.
5. Record backup timestamp, last acknowledged recoverable write, restore start, verification completion, software versions, checks and any discrepancies. Calculate observed recovery time and recovery-point gap from these measurements; do not substitute local-test timings.
6. A designated operator reviews the evidence before any real cutover. Destroy the isolated environment and copied data according to the approved retention process after evidence is retained; this document does not authorize deleting production resources.

Passing the automated fixture test proves the tested code paths, not the state of AWS backups, production key custody, disaster recovery or regional availability. No production restore has been performed by this change.

## Backup coverage and compatibility

New PollyDB snapshots selected through `records` cover the partition's JSON records and custom tables. Each table carries structured column options, row counts and content checksums inside the authenticated archive. Restore recreates private physical tables with owner policies and metering triggers in a single transaction and accepts only an empty destination. An interrupted successful restore can be retried using the same job ID.

Older records-only archives remain records-only; taking a new snapshot is required for custom tables. Unsupported custom defaults/constraints are rejected explicitly rather than omitted. Foreign keys and arbitrary CHECK/default expressions require a full PostgreSQL backup. Ordinary application-created column types, arrays, nullable fields, primary/unique flags, comments/sensitive flags, literal defaults, now() and gen_random_uuid() are supported. Regional archives still require explicitly configured external storage. Do not deploy the new writer until every reader/worker uses the matching release; old readers cannot restore multi-table partition archives.

## Shared-host resource safeguards

Compose now limits the API to 1 CPU, 640 MiB memory/no extra swap and 128 processes; web uses 0.75 CPU, 512 MiB/no extra swap and 128 processes. Operator overrides are API_CPU_LIMIT, API_MEMORY_LIMIT, WEB_CPU_LIMIT and WEB_MEMORY_LIMIT. Validate against the actual host's memory and peak workload before rollout. Crossing memory limits can restart a container; alert on OOM/restarts and retain request deadlines/retry semantics.

These are service-container limits, not customer CPU/RAM allocations. Per-customer workload isolation still requires separate execution boundaries and trusted routing. No isolated customer tier or availability guarantee is enabled by these settings.
