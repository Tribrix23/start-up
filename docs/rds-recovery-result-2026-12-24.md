# Production RDS recovery rehearsal — 2026-12-24

An actual point-in-time recovery of the encrypted Tokyo RDS PostgreSQL instance `pollybase-db` was requested at 16:35:42 UTC into the private, Single-AZ `db.t4g.micro` instance `pollybase-rehearsal-20261224163542`. Its dedicated security group accepted PostgreSQL traffic only from the existing Tokyo verification server's security group and had no outbound rules. The source database was not restored over or reconfigured, and no application workers were started against the copy.

## Observed verification

The worker-free verifier connected with certificate-verified TLS and read-only transactions. Verification ran from 18:38:33.391 to 18:38:33.812 UTC using the current web image on Tokyo, with CPU/memory/process caps.

The restored database contained one account, one cluster, and one PollyDB partition. There were no records, custom tables, saved provider credentials, MFA secrets or managed backup artifacts in that restored production database. Consequently those categories could not be exercised against production data. Separate local fixture tests cover populated custom-table snapshots, records, credential decryption and encrypted artifacts; those are distinct evidence.

Keys were read only inside the verifier container from the existing host configuration. No key values, plaintext credentials or customer rows were printed. This does not prove independent off-host key custody or a total-host-loss recovery. Source account/cluster counts were collected as a moving reference, not an exact comparison to the historical recovery point. External provider databases and filesystem/external artifacts were outside this RDS restore.

## Cleanup confirmed

The temporary database was deleted without a final snapshot and with deletion of its automated backups. The dedicated security group was then removed. Cleanup completed at 18:40:37.362141 UTC. A final AWS inventory confirmed:

- Temporary DB instances: 0.
- Temporary automated backups: 0.
- Temporary manual snapshots: 0.
- Temporary security groups: 0.
- Original `pollybase-db` status: available.

The live Tokyo API and web health endpoints both returned `ok: true` after verification. No production application deployment was performed as part of this rehearsal.

The run was interrupted before verification and resumed later; elapsed wall time is not an uninterrupted recovery-time objective measurement. The CloudShell one-hour background cleanup fallback did not remove the copy before resumption, so it must not be treated as a durable cleanup guarantee. The operator/controller explicitly deleted the copy and independently confirmed absence. Future unattended rehearsals need a durable AWS-side expiry mechanism before provisioning, or continuous supervision through confirmed cleanup.

Machine-readable evidence is retained locally under `.next/recovery-evidence/rds-20261224163542/` (`run.json`, `verification.json`, `cleanup.json`). Actual AWS charges must be read from billing after they settle; the estimate is not an invoice.
