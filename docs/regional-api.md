# Regional PollyDB API release

## Shared PollyDB SQL editor

The shared-partition SQL editor uses a dedicated handler for
`POST /api/clusters/<cluster>/databases/<database>/explore?sqlwrite=1`.
It accepts the same SQL preview and confirmation payload as the editor.
The handler parses SQL and rebuilds operations against the authenticated
partition's physical tables. User SQL never runs directly against the shared
regional database. CREATE TABLE, INSERT, filtered UPDATE and DELETE, and
supported column alterations use local ownership, MFA and storage checks.
SERIAL uses an identity column. INT, DECIMAL precision and scale, and
CURRENT_TIMESTAMP defaults are supported. Inserts accept up to 1,000 rows
within the request-size limit and execute in one transaction. UPDATE and
DELETE require WHERE and at most 100 matching rows. Shared-partition SQL
does not support cross-partition references, arbitrary functions or policy
targets. A multi-statement script still commits each statement independently.

Bounded `INSERT INTO ... SELECT ... FROM generate_series(start,end) AS i`
is supported for 1–1000 generated rows. The compiler permits scalar literals,
the generator variable, arithmetic, arrays, CASE, built-in casts, timestamps,
intervals, and the allowlisted RANDOM, ROUND, FLOOR, CEIL, ABS and COALESCE
functions. It rejects table reads, subqueries and other functions. Expressions
run with a catalog-only search path. Generated rows then use the same metered
partition insert path and transaction as explicit VALUES inserts.

## Regional authority

Release regional-20261228-v4 adds explicit regional authority. Run the
`regional-authority adopt` command using the regional container configuration
after verifying the local store identity and a permission snapshot less than
60 seconds old. Adoption is serialized against the publisher. The gateway then
uses durable local access records and reports `authority=regional` and
`maxSnapshotAgeSeconds=0`. The original replicated mode retains its 60-second
freshness requirement until adoption.

Existing regional reads and writes continue when the central service is
unreachable. Session and key expiration, ownership, CIDR rules, scopes, local
storage limits and pause checks still apply. Optional background synchronization
accepts account changes when the primary is available. Locally issued keys,
revocations and pauses survive those updates. Account login, new provisioning,
billing and coordinated topologies still require the central service. Permission
changes made centrally cannot take effect during disconnection. A revoked central
session or key can remain usable locally until its expiry or local revocation.

Regional policy synchronization includes each owner's destructive-operation MFA
requirement and each session's MFA verification timestamp. It excludes TOTP
secrets, pending enrollment secrets and recovery codes. Regional SQL and Explorer
writes enforce the same five-minute verification window as the primary API.
When MFA is required and that window expires, account security verification must
be completed before additional protected writes can proceed.

Run `docker exec pollybase-api-1 /server regional-authority status` to inspect
authority. Operator actions include `revoke-key <sha256>`,
`revoke-session <sha256>`, `pause-cluster <uuid>`, `resume-cluster <uuid>` and
`issue-key <uuid> gateway:read` (or `gateway:write`). Key issuance prints a new
secret once. Keep it out of application logs and commit history. These commands
operate solely on the regional database. They require trusted host access.

Singapore currently uses the verified HTTPS origin
`https://pollybase-sg.devctr.com`. Frontend routing must be deployed and tested
separately. Gateway health alone does not prove that production requests use it.

The staging instructions below describe replicated mode. Its 60-second outage
limit applies until the explicit adoption step above.

The split frontend forwards a supported data request directly to the cluster's local HTTPS gateway. The gateway uses two connection pools on the same regional PostgreSQL store, one for local authorization and compute leases and one for tenant payloads. The regional container refuses a control DATABASE_URL. Singapore needs no new inbound access to Tokyo PostgreSQL.

The primary worker uses its existing outbound store connection to publish an atomic, region-filtered authorization snapshot about every ten seconds. It contains session and token hashes, expirations, scopes, CIDR rules, ownership, plan status, infrastructure tier, storage reservations and aggregate account usage. Passwords, unencrypted tokens and external database credentials are excluded. Storage usage and deduplicated request event summaries flow back asynchronously. Account creation, provisioning, login, billing, subscriptions and scheduling stay central.

## Limits and cutover gates

- A permission change or revocation takes effect after synchronization. New requests fail closed if the snapshot is older than 60 seconds. Already admitted requests have a separate 15-second execution deadline. Treat a sustained central outage as an availability incident. Keep clocks synchronized. The primary must have CREATE permission on the existing dedicated regional database for the pollybase_edge schema. A projection over 16 MiB stops updating. Monitor snapshot age, sync errors and the regional event queue.
- Enable only for regions dedicated to shared managed PollyDB. The local contract covers records, the database explorer, managed SQL, SDK database listings, records tables and queries. Mixed external-provider clusters, isolated databases, collections, coordinated sharding, cascade and colocation workflows are outside this release. Do not cut over those regions. Restrict provisioning to compatible workloads. Verify every intended cluster is in the projection. New clusters, new sessions and new partitions may take one sync cycle to appear.
- No data migration. Keep the Tokyo control database, central worker and existing storage registration. Never initialize the existing Singapore store again. The Singapore service uses one existing store entry and its CA, its own HTTPS bridge key and no Tokyo database or provider encryption key. Verify the RDS endpoint, storage ID, account, region and private access before staging.
- Verify the frontend runs near the users, outside Tokyo for Singapore traffic. A frontend or proxy hosted solely in Tokyo would still carry user payloads there. The same applies to wildcard SDK DNS. Frontend regional routing requires POLLYBASE_ROLE=frontend. The primary web server must use POLLYBASE_ROLE=api. A combined frontend/backend cannot activate this route.

## Staging

1. Verify the release checksums. Load the same Linux amd64 API image on the primary and regional host. Stage the new web image on the primary. Keep existing image tags for rollback. Deploy the matching primary web and API images using the existing deployment process. Preserve all existing settings. Enable POLLYBASE_SYNC_REGIONS=ap-southeast-1 on the primary worker (or combined API). Keep POLLYBASE_LOCAL_API_REGIONS unset during preparation. Confirm a fresh pollybase_edge.snapshot in the regional store. This step authorizes copying regional identity and policy metadata and incurs ordinary inter-region transfer.
2. Provision /etc/pollybase/regional-api.env on the Singapore host with PUBLIC_ORIGIN matching the primary and a new unique 32-byte hex POLLYBASE_BRIDGE_KEY from a secret manager. Place the single existing Singapore entry in /etc/pollybase/regional/stores.json with the registered storage ID, local login and a verified TLS URL. Mount the CA at /etc/pollybase/rds.pem and match the in-container certificate path. Provide the non-root container read access only. Never copy the primary environment or the multi-region registry.
3. Place deploy/compose.regional.yaml under /home/ubuntu/pollybase/v1. Set CONTROL_REGION=ap-northeast-1, API_REGION=ap-southeast-1 and RELEASE to the staged tag. Start the standalone regional API with the following command on the regional host.

```sh
docker compose -p pollybase -f deploy/compose.regional.yaml up -d --no-build --pull never api
```

4. Keep port 18081 on loopback. Use a regional HTTPS reverse proxy that preserves the bridge and visitor headers. Restrict ingress to the trusted frontend. Check /healthz for ok=true, authorization=local, region=ap-southeast-1 and maxSnapshotAgeSeconds=60. Confirm an unsigned request is forbidden. Change the pinned admin connector role from regional-storage to regional-api only after this check succeeds.
5. Configure the split preview frontend with server-only POLLYBASE_REGIONAL_APIS containing {"ap-southeast-1":{"origin":"https://sg-api.example.invalid","key":"replace-with-dedicated-key"}}. Replace the example with the verified HTTPS origin and matching secret. Pin every existing Singapore cluster UUID in POLLYBASE_CLUSTER_REGIONS as {"existing-cluster-uuid":"ap-southeast-1"}. Unpinned legacy IDs need the authenticated central placement directory on cache misses. Updated primary processes issue UUIDv8 placement hints for new local clusters. The regional gateway independently verifies the cluster, ownership and permissions. Pinned and marked requests fail closed when their destination is missing.
6. Test with a disposable Singapore cluster, a read-only SDK key and a session. Require X-Pollybase-API-Region=ap-southeast-1 on successful requests, verify the record in Singapore and inspect request traces at both ingress points. Confirm no SQL or payload goes to Tokyo. Verify Tokyo cluster traffic separately. Verify expiration, revoked keys, CIDR and storage ceilings. Test a failed region and confirm no write replay.

## Activation and rollback

Drain production requests for the affected region and pause new provisioning during handoff. Set POLLYBASE_LOCAL_API_REGIONS=ap-southeast-1 on all primary APIs and workers, then activate the verified frontend routing and legacy pins. The primary now rejects misplaced compute requests and publishes the snapshot. Restore traffic only after successful end-to-end tests. For independent scaling, add healthy Singapore gateways behind the same regional HTTPS origin. Each uses the same store and shared regional compute leases. Check PostgreSQL connection budgets per replica.

To roll back, drain the regional gateways. Clear the affected primary activation flag and restore the last working central frontend and primary deployment together. Leave the regional store and registration intact. Remove the region from background sync only after reconciliation. Check ambiguous writes by record ID before retrying. Do not replay or fail over a write to another store.
