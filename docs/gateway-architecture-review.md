# Gateway architecture review and improvement plan

## Purpose and evidence

Applications using the Pollybase gateway depend on its request path. Healthy provider databases cannot serve those application requests when the gateway path is unavailable. Production readiness therefore requires evidence for the gateway, its frontend proxy, its metadata database, its secrets and its background workers together.

This document tracks implementation and local verification. No production resources were changed. The local tests below do not establish AWS availability, production capacity or deployment-wide security.

Priority P0 means a gate before claiming the relevant production guarantee. P1 means work to complete before increasing customer workload substantially. P2 means an optimization to prioritize from measurements. These priorities are recommendations.

## Implementation status checklist

Use this checklist to track work against this review. Checked items below identify completed documentation work or existing code found during review. They do not establish deployment status or a production guarantee. Keep an improvement unchecked until its completion evidence in the backlog is recorded.

### Finished review and planning

- [x] Review all seven architecture concerns against repository evidence.
- [x] Document all ten sharding, replication, routing and row-count requirements.
- [x] Record existing safeguards and their limitations.
- [x] Define prioritized implementation tasks and acceptance evidence.
- [x] Record the completed RDS rehearsal and the recovery cases it did not cover.
- [x] Specify online sharding requirements and separate them from maintenance-mode behavior.

### Existing implementation found in code

These foundations exist. Their broader rollout and failure scenarios remain part of the pending work below.

- [x] Reusable provider connection pools with bounded acquisition waits.
- [x] Shared provider connection reservations across participating gateways.
- [x] Cluster compute admission and process-level request limits.
- [x] HTTP deadlines and graceful shutdown.
- [x] Encrypted provider credentials and verified provider TLS connections.
- [x] Tenant ownership checks, API scopes and isolated PollyDB storage paths.
- [x] Replica eligibility checks and process-local health-aware selection.
- [x] Conditional sharded writes and supported idempotent retry handling.
- [x] Durable related-table coordinator decisions, receipts and recovery paths.
- [x] Maintenance migration with source write fencing and verification before activation.
- [x] Related-family compatibility checks and grouped activation.
- [x] Native PostgreSQL replication and the separate PollyDB snapshot path.
- [x] Explicit table and target confirmation for supported planned promotion.

### First three priorities implemented locally

These results use disposable PostgreSQL 19 databases on Windows. The release gates below remain open until staging evidence is recorded.

- [x] **ONLINE-01** · [Policies](../components/dashboard/table-sharding-setup.tsx) offers online initialization and explicit maintenance. [The worker](../backend/table_initialization.go) captures keys, copies privately, replays changes and switches verified tables. [TestOnlineTableInitialization](../backend/table_initialization_test.go) passed source reads, insert/update/delete, rollback, same-key edits, early switch refusal, executor replacement, mirror checks, an unrelated insert and concurrent parent reads and child inserts. Three runs acknowledged six, five and seven concurrent child inserts. The slowest insert in each run took 193.7 ms, 1.026 s and 292.2 ms respectively. Every child joined its parent on exactly one owner. These are local observations. They do not measure the full cutover window. [TestIsolatedPollyDBOnline](../backend/isolated_storage_test.go) passed both directions with an isolated PollyDB database and a PostgreSQL peer.
- [x] **HA-01** · [Process roles and election](../backend/process_roles.go) separate schema migration, serving and scheduling. [TestGatewayRedundancy and TestShardLeaseTakeover](../backend/process_roles_test.go) passed concurrent migrations, region mismatch and schema downgrade rejection, single-leader exclusion, cancellation after forced PostgreSQL session loss, standby takeover, duplicate shard claim rejection and replacement of an expired lease.
- [x] **HA-02** · [The web probe](../app/api/health/route.ts) checks Go readiness and its own metadata access. The local two-process test passed drain rejection and confirmed that the second Go process stayed ready after the first was killed. [The staging overlay](../deploy/compose.ha.yaml) passed Compose configuration validation and [the drain script](../deploy/roll-target.sh) passed Bash syntax validation. No live load balancer or instance was modified.

### Online initialization follow-up

- [x] Prepare destinations concurrently, check source identity under lock, and recover from a source commit before destination publication. The two-server PostgreSQL test exercised rollback on a racing edit, a simulated interruption after the source commit, and an expired worker lease.
- [x] Exercise Data Workspace inserts, edits and deletes, confirmed SQL updates, gateway SELECTs and a post-switch join across two owners. See [supported routes and limits](table-sharding.md#online-initialization).
- [x] Run [the opt-in workload](../backend/online_benchmark_test.go) with `POLLYBASE_BENCHMARK=1`, `TEST_REPLICATION_POSTGRES_BIN` set to the disposable PostgreSQL binaries, and `go test . -count=1 -run '^TestOnlineBenchmark$' -v` from the backend directory. The local run used a 100,000-row table, four clients, 80% first-page reads and 20% inserts. It confirmed 2,000 inserts and zero HTTP failures across 10,000 handler calls. Baseline p95/p99 were 107/314 ms. During copying they were 41/105 ms. The baseline ran first, so cache warming and host load can affect comparisons. The worker stopped at a checkpoint after 320 copied rows. This measures a sample during copying, excluding full migration, WAN, load balancing, and production authentication costs.
- [ ] Benchmark a full migration through the public endpoint under representative concurrent traffic. Measure activation duration, failed and duplicate writes, timeouts and provider latency. Compare repeated warm runs under the same load.
- [ ] Exercise the [staging read probe](../deploy/check-ha.mjs) against two independent hosts during a drain and a host outage. Reconcile test writes separately. Track database failover separately from gateway failover.

### Priorities 4–6 implemented and tested locally

- [x] **SEC-01 · Tenant isolation.** Validate browser cluster ownership before dispatch, bind personal token scopes to actual route segments and recheck token and cluster key grants at use. [Two gateway handlers](../backend/tenant_credentials_test.go) tested foreign identifiers, denied data access, scope restrictions, network rules and revocation against the same control database.
- [x] **SEC-02 · Credential rotation and recovery.** [Versioned keys](../backend/credential_ring.go) read legacy and named envelopes. [Maintenance commands](../backend/credential_maintenance.go) verify the catalog and re-encrypt each cluster transactionally. An interrupted rotation rolled back. A fresh process used only the new key and a dump restored on another local PostgreSQL server to read a provider test record.
- [x] **CONS-01 · Write guarantees.** Added [durable Table API receipts](../backend/gateway_receipts.go) and the [operation matrix](gateway-safeguards.md#write-outcomes). [Two-handler tests](../backend/gateway_receipts_test.go) covered competing inserts, changed requests, lost confirmation after provider commit, cutover and replay of edits and deletes after a row disappeared.

### Priorities 7–9 implemented for rehearsal

- [x] **ROUTE-01 · Route validation.** Bind PostgreSQL Table API discovery and pagination to a relation and credential version. Recheck ownership, physical table reservations and online source state before execution. Revalidate live replica grants and routing edges after connecting. See the [route change tests](../backend/gateway_route_changes_test.go).
- [x] **REC-01 · Populated restore.** [A two-process rehearsal](../backend/populated_recovery_test.go) shut down the original database servers, restored two synthetic accounts and their providers on fresh servers, reopened encrypted artifacts and checked relationships, isolation and replay through HTTP.
- [x] **SCALE-01 · Capacity harness.** Run [authenticated HTTP workloads](../backend/gateway_capacity_test.go) through one and two gateway processes. Short bursts can wait up to 150 ms for a Table API slot within the existing deadline. Full queues return a retry delay. See the [results and staging procedure](gateway-rehearsal.md).

### Priorities 10–12 implemented for rehearsal

- [x] **ISO-01 · Fault isolation.** Bound active and waiting compute requests per account on each gateway. Repeated PostgreSQL connection failures trigger a cooldown with one recovery probe per pool. The [isolation drill](../backend/gateway_isolation_test.go) exercises separate customers on disposable PostgreSQL.
- [x] **OPS-01 · Operational visibility.** Logs & Alerts shows filtered HTTP counts, p95 duration, checkout issues and throttles. Open an event for timing and route details. Cluster-wide warnings identify old unconfirmed provider writes and unfinished related writes.
- [x] **EXIT-01 · Independent access.** Export SQL from verified backups and import into PostgreSQL. [Reconstruction tests](../backend/backup_export_test.go) cover typed PollyDB data, mirrored rows, deletions, relationships and independent writes. Follow the [operations and exit guide](gateway-operations-and-exit.md) before changing application writers.

### Pending implementation or strengthening

Every item here corresponds to the backlog and its completion criteria. Some extend existing code and others require new infrastructure or operational evidence.

- [ ] **ONLINE-01 · FIRST PRIORITY** · Prove recovery, sustained traffic, retry safety and a measured cutover budget before promoting online initialization beyond preview.
- [ ] **HA-01 · Multi-instance topology** · Rehearse concurrent startup and takeover in staging, including worker session loss during each kind of side effect.
- [ ] **HA-02 · Gateway redundancy** · Deploy independent staging targets and measure host loss, rolling updates and rollback through the real load balancer.
- [ ] **SEC-01 · Tenant isolation evidence.** Extend the matrix to every nested resource, background job and administrative path. Repeat it on every deployed gateway using actual service roles.
- [ ] **SEC-02 · Key custody.** Verify independent secret recovery, a staged rotation and a restore including historical backup artifacts on a replacement host.
- [ ] **CONS-01 · Distributed interruptions.** Test host loss, dropped acknowledgements and control database failover under load. Monitor unresolved receipts and validate retention and reconciliation before pruning.
- [ ] **ROUTE-01 · Deployment evidence.** Overlap promotion and movement with traffic through different deployed gateways. Validate access changes, stale requests and fallback against the actual providers.
- [ ] **REC-01 · Independent recovery.** Restore off-host snapshots, provider state, artifacts and independently escrowed secrets on replacement infrastructure. Time the entire handoff and measure any lost acknowledgements.
- [ ] **SCALE-01 · Production capacity.** Repeat the [load report](gateway-rehearsal.md) on production-sized staging infrastructure. Measure sustained load, shard scans, coordinated writes and remaining capacity after host loss.
- [ ] **ISO-01 · Deployment evidence.** Measure healthy customer tail latency during sustained overload, provider timeouts, failed jobs and host loss on multiple gateways.
- [ ] **OPS-01 · Operational drills.** Exercise external paging, cross-host request correlation, missing event detection and operator reconciliation during an outage.
- [ ] **EXIT-01 · Full handoff.** Rehearse a production-sized application cutover with independently retained artifacts, credentials and rollback after losing the original host.
- [ ] **DATA-01 · Deployment gates.** Extend schema compatibility and readiness coverage through interruption and resume.
- [ ] **DATA-02 · Copy availability.** Verify one-copy and multiple-copy behavior during owner failure.
- [ ] **REPL-01 · Target freshness.** Strengthen per-target freshness, error reporting, mode compatibility and plan validation.
- [ ] **PROMOTE-01 · Planned handoff.** Extend confirmation, writer fencing and interrupted-promotion coverage.
- [ ] **DATA-03 · Placement and counts.** Improve skew reporting, count definitions, observation timestamps and verified cleanup visibility.
- [ ] **PERF-01 · Caching.** Add measured, versioned metadata and policy caches with invalidation and revocation coverage.
- [ ] **GEO-01 · Regional gateways.** Provision and verify regional request serving and failover.

### Online sharding sub-checklist

The online preview covers initial enrollment of eligible public PostgreSQL tables through the v1 Table API. Existing maintenance and rebalance operations retain their separate restrictions.

- [ ] Define acceptance targets for continued reads and writes throughout initialization, including a measured maximum cutover delay. A maintenance freeze does not satisfy this requirement.
- [x] Persist source identity, phase, worker lease and related-family epoch.
- [x] Keep complete source reads available through the supported Table API during copying.
- [x] Capture committed source changes durably when writes continue during copying.
- [x] Copy into isolated staging relations and reconcile changed keys with token-checked acknowledgements.
- [ ] Record replay progress and bound capture lag, retention and resource usage.
- [x] Fence writers and executors, check empty journals under source locks and switch the whole family together.
- [ ] Recover safely from gateway restart, provider failure and interrupted cutover.
- [x] Show source service, copy progress and the routing switch in Policies.
- [ ] Pass continuous-workload, relationship, duplicate-retry and failure-isolation drills.
- [ ] Record measured cutover delay and supported provider/table combinations.

### Updating a status

For a completed improvement, add the implementing change reference, verification environment, result and evidence location beside its checklist entry. If the code exists but the required deployment or drill is outstanding, keep the overall improvement pending and record the completed portion. Assign an owner and review the checklist as part of each release.

## Findings at a glance

| Concern | Existing foundation | Remaining gap | Priority |
| --- | --- | --- | --- |
| Single point of failure | ALB deployment instructions, graceful shutdown, metadata health check | Supplied deployment has one application host. Redundancy and failover across hosts are unproven. | P0 |
| Scalability | Concurrent Go handlers, bounded admission, reusable provider pools, shared reservations | No measured capacity envelope or verified multi-instance deployment and worker coordination. | P1 |
| Security | Versioned credential encryption, verified TLS, ownership checks, API scopes, isolated PollyDB storage | Prove deployment-wide tenant isolation, independent key recovery and credential rotation. | P0 |
| Data consistency | Conditional writes, keyed provider receipts and durable related-table recovery protocols | Prove recovery during actual process and dependency failures. | P0 |
| Routing correctness | Explicit targets, persisted ownership, replica eligibility checks and health-aware selection | Test stale state, target ambiguity, revocation and ownership moves across multiple gateways. | P0 |
| Fault isolation | Tenant-scoped pools, deadlines, admission limits and replica backoff | Shared process and metadata capacity can still spread failures across customers. | P1 |
| Vendor dependency | External databases remain independently accessible. Verified snapshots support PostgreSQL export. | Rehearse the full application switch and rollback off-host. | P1 |

Encryption and transaction recovery already exist. The main work is to strengthen deployment architecture, define precise guarantees and collect repeatable evidence.

## 1. Remove the application host as a failure point

### Current evidence

- [AWS deployment](../deploy/AWS.md) covers the default single host and a two-host staging rehearsal. Each target needs the web bridge and Go API.
- [API startup](../backend/main.go) defaults to combined operation. The overlay uses a serialized migration, independent serving processes and one elected scheduler with a standby. Election requires a dedicated PostgreSQL session. Each job still needs its own recovery safeguards.
- The Go readiness endpoint checks drain state, the writable control database, schema generation, catalog and region. A healthy probe alone cannot prove a customer request will finish.
- [Regional storage](regional-storage.md) places data in regional stores but still routes through the primary API. It explicitly warns against starting another complete deployment against the existing control database.

### Build and strengthen

1. Rehearse provisioning, regional identity, job ownership and cleanup under concurrent staging startup.
2. Interrupt the scheduler session during active work. Verify durable job claims, fencing and restart recovery prevent duplicate effects.
3. Run at least two complete serving targets on independent hosts across Availability Zones, with load balancing for every required hop. Review the Vercel-to-bridge path as part of the design.
4. Check that control loss removes a target from rotation and a single customer's provider failure leaves global readiness intact.
5. Exercise rolling deployment with readiness gating, connection draining and rollback to a compatible version.
6. Establish control-database failover and independent recovery of credentials and backup artifacts. Two gateways sharing one unavailable metadata service do not restore service.

AWS health checks normally steer requests toward healthy targets. When every target is unhealthy, ALB can route to all targets anyway. Verify this failure case and keep rejection behavior correct inside the application. See [AWS target health checks](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html).

### Evidence required

Stop one serving process, terminate one application host, interrupt metadata connectivity and perform a rolling update under representative traffic. Record failed requests, recovery time, duplicate effects, unresolved operations and remaining capacity. Recovery must complete without manual request rerouting. Agree on availability and recovery targets before treating the exercise as a pass.

## 2. Establish a capacity envelope

### Current evidence

- [Provider pooling](../backend/sharding_pool.go) reuses connections, scopes pools by tenant and credentials, bounds pool count and limits acquisition time.
- [Provider leases](../backend/provider_leases.go) coordinate reservations across participating gateways.
- [Compute admission](compute-admission.md) limits active work per cluster across API processes. Starter Edge admits five to nine simultaneous requests depending on subscription with a brief bounded wait.
- [Process admission](../backend/request_admission.go) separately caps admitted requests in one process.
- The [HTTP capacity rehearsal](gateway-rehearsal.md) measures queue wait, read and write latency, accepted throughput, controlled rejection and recovery. It uses disposable databases on a single machine.
- Related-table coordination includes cluster-wide serialization. The local synthetic observations in [the coordinator notes](atomic-coordinator.md) are not an HTTP or production capacity benchmark.

### Build and strengthen

- Measure end-to-end latency, throughput, errors, queue wait, connection acquisition, metadata query load, CPU and memory for reads, writes, shard scans and coordinated operations separately.
- Repeat with one, two and more serving instances after the multi-instance prerequisites above pass. Include a hot customer and many small customers.
- Budget provider, metadata, provisioning and worker connections together. Pool limits on separately registered connections to one physical database remain separate.
- Configure autoscaling from observed saturation and latency. Define a minimum redundant serving capacity and the capacity retained after losing a host.
- Evaluate lock granularity in coordinated writes only after preserving the existing ordering and recovery guarantees.

### Evidence required

Retain workload shape, instance sizes, regions, row sizes, shard counts and service versions alongside p50/p95/p99 latency and error rates. Demonstrate controlled rejection during overload and bounded recovery afterward. Additional instances should improve the measured bottleneck without exceeding provider connection budgets.

## 3. Prove tenant and credential isolation

### Current evidence

[Credential handling](../backend/database_connector.go) uses AES-GCM with random nonces and cluster-bound additional authenticated data. Connection saving fails when encryption is unavailable. [Pool keys](../backend/sharding_pool.go) include tenant identity and credential ciphertext.

[Isolated storage](../backend/isolated_storage.go) and [its tests](../backend/isolated_storage_test.go) cover database and role boundaries for PollyDB. Physical host resources can still be shared. Application authorization remains necessary even when the storage boundary is correct.

### Build and strengthen

- Create an access matrix covering account, cluster, database, table, collection, key, backup, log and job ownership. Exercise identifiers copied from another tenant on every relevant API path.
- Review credential access, key custody and role privileges in the actual deployment. Rehearse the [rotation and restore procedure](gateway-safeguards.md#credential-rotation).
- Verify that revoked keys, changed scopes and modified network rules take effect on every serving instance.
- Exercise restored credentials and isolated database ownership using populated fixtures. Verify redaction in error responses, metrics and logs.
- Preserve authorization checks on every request when adding caches. A performance cache must not extend access after revocation.

These checks follow the principles of least privilege and per-request authorization in the [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).

### Evidence required

Cross-tenant operations are denied without returning another tenant's data or disclosing credentials. Rotation preserves authorized reads, restarts use the expected keys, and revoked access stays denied on every instance.

## 4. Publish and test write guarantees

### Current evidence

The [SDK](../sdk/javascript/README.md) describes single-row operations and conditional writes. [Related-table coordination](atomic-coordinator.md) has two distinct protocols.

| Operation path | Guarantee to preserve | Boundary to explain |
| --- | --- | --- |
| Ordinary PostgreSQL Table API write | A keyed request reserves a receipt before DML. A confirmed replay returns the original result. | An unknown commit requires reconciliation. See [write outcomes](gateway-safeguards.md#write-outcomes). |
| Conditional sharded edit | Version preconditions and supported idempotent retry handling | A conflict requires reading and reconciling the current record. |
| Gateway-managed related family, protocol 2 | Durable decision, provider receipts, recovery and atomic visibility through API barriers | Local provider commits are independent. Direct SQL readers may observe intermediate changes. An unavailable participant can block family access. |
| Legacy prepared coordinator, protocol 1 | Recorded prepared-transaction protocol and recovery evidence | Pending operations retain their original server requirements. |
| Replica or snapshot read | Routing and freshness rules for that read mode | A destination can trail the source. Missing lag information does not prove freshness. |

### Build and strengthen

1. Maintain an operation matrix covering success, retry, conflict, timeout, unknown commit and partial dependency failure. Align SDK errors and user messages with it.
2. Inject failures before and after durable decisions, provider commits and acknowledgements. Repeat against two competing gateways and during ownership moves.
3. Verify that retries with the same key and body produce one logical effect. Reject reuse for a different operation.
4. Restore the metadata decision, provider receipts and required history together. Document retention dependencies so cleanup cannot remove live recovery evidence.
5. Provide an operator view for pending recovery with participant status and the next supported action. Bound customer waits and retain clear pending states.

### Evidence required

Never report success before the operation's documented completion condition. API reads must not expose an unresolved coordinated result as a completed transaction. Recovery must identify missing or mismatched evidence and avoid inventing a successful outcome.

## 5. Verify routing against ownership and change

### Current evidence

[Gateway routing](../backend/gateway_routing.go) queries persisted replication membership and policy state, filters candidates by readiness and lag, and rechecks subscription membership in the serving transaction. It keeps process-local replica health and backoff. [Routing tests](../backend/gateway_routing_test.go) cover selection behavior and parsed relations.

Catalog discovery still reads provider catalogs. PostgreSQL Table API requests carry a private relation OID and connection fingerprint through execution. A changed relation or connection invalidates its page cursor. The replica path rechecks persisted membership, policy state and credential versions after acquiring the connection.

### Build and strengthen

- Require a unique authorized target. Test duplicate table names, guessed IDs, deleted connections, changed credentials and conflicting target fields.
- Test requests overlapping shard moves, stopped policies and replica promotion. A retry must use the same logical target and preserve the requested consistency.
- Reject an unsafe destination. Only use source fallback when the source is authorized and satisfies the operation.
- Record logical target, route decision and ownership version where available in sanitized request telemetry.
- If measurements justify caching, key entries by tenant, cluster, target and version. Specify invalidation for schema, membership, credential, policy and authorization changes before enabling the cache.

### Evidence required

Across multiple gateways, no request reaches another tenant's database or a stale shard owner that cannot safely serve it. Source fallback must never duplicate a write or serve an unapproved table. Stale-cache and revoked-access tests belong in the release suite.

## 6. Keep failures within their intended boundary

### Current evidence

Each authenticated account can hold up to 12 active or waiting compute requests per gateway. Each PostgreSQL pool backs off after three connection failures and permits one recovery probe. Replica selection has separate backoff. The pre-authentication ceiling and control database remain shared. [Logs & Alerts](gateway-operations-and-exit.md#troubleshoot-a-slow-or-failed-request) reports checkout failures, capacity pressure and unresolved work.

### Build and strengthen

- Add or verify fair request admission across tenants and destinations so one slow provider cannot occupy all service capacity.
- Bound provider connection attempts, DNS/TLS work, retries and pending queues within the request deadline.
- Measure cooldowns during sustained faults across gateways. Evaluate equivalent protection for provider paths outside the PostgreSQL pool.
- Separate expensive scans, imports, backups and recovery work from interactive serving capacity.
- Track saturation and failures per tenant and destination without exposing credentials or private queries.

Related family operations intentionally depend on all required participants. Preserve that consistency boundary while isolating unrelated clusters and customers.

### Evidence required

Make one test database unreachable and saturate one test customer while exercising an unrelated healthy customer. The healthy workload must stay within an agreed latency and error budget. Repeat during a failed background job and during recovery.

## 7. Make exit and emergency access practical

### Current evidence

External databases stay with their providers. Direct provider clients can access them when their own credentials and network paths permit. Sharding placement, gateway read barriers and API credentials add semantics that direct SQL does not reproduce.

PollyDB users can [export a verified snapshot or restore it into their own PostgreSQL database](gateway-operations-and-exit.md#move-an-application-off-the-gateway). A shared server login is never required.

### Build and strengthen

- Rehearse the published exit procedures for ordinary external tables, replicated tables, sharded families and PollyDB against deployed providers.
- Export schemas, typed rows and relationships in usable formats. Include the logical-to-physical mapping required to reconstruct sharded tables.
- Define a quiesce and reconciliation procedure for moving writes away from the gateway. Resolve pending operations before changing the writer.
- Describe how to verify counts, keys, relationships and selected values after export or reconstruction.
- Provide an emergency operator recovery path with independently stored instructions, credentials and keys. Avoid automatic direct-write fallback that could bypass coordination.

### Evidence required

Take an example application off the gateway using the documented process. Verify its reads and writes against the reconstructed destination. Repeat a restore when the original application host is unavailable.

## 8. Strengthen table deployment and operational guarantees

These ten conditions belong alongside the gateway availability work. Several are inherent trade-offs that need clear presentation and verification. Additional engineering should prevent a customer from mistaking a configured policy, visible table or healthy connection for a ready data path.

| Area | Requirement or limitation | Improvement to create or strengthen | Evidence required |
| --- | --- | --- | --- |
| Sharding distribution | Hash placement does not guarantee equal row counts. Related families and hot range/time values can concentrate storage and traffic. | Show per-owner logical rows, physical bytes and request load. Preview placement and family size before a move. Explain which metric is skewed. | Exercise small samples, large uneven families and hot keys. Compare expected owners with actual ownership. Rebalancing must preserve relationships and avoid promising exact equality. |
| Related tables | The whole family must be eligible and compatible with the supported migration protocol. | Keep compatibility checks in the backend and show actionable per-table failures. Revalidate the source schema and destination identity at execution time, including resumed jobs. | Reject unsupported relationships, incompatible destinations, changed constraints and changed triggers before unsafe copying or activation. A blocked migration must retain an explained, recoverable state. |
| Sharding deployment | Application cutover must wait for verification and activation of every required family member. Tables can be visible while partially copied. | Enforce the readiness gate on every application read and write path. Show copying, verification, activation and recovery separately. Provide a cutover checklist with a small verified gateway read. | Send traffic during each migration phase and after restart. It must not receive a partial table as a successful complete result. A resumed status update must not hide a real failure. |
| Sharding redundancy | One copy per row has no mirror. Its owner failing can make those records unavailable. More copies can increase write dependencies. | Show the failure consequence beside Copies per row. Distinguish physical databases, hosts and failure zones when explaining independence. | Stop one owner with one-copy and multiple-copy fixtures. Verify read and write behavior against the documented guarantees. Do not report a successful write with a missing required copy. |
| Replication freshness | Snapshot destinations reflect the last successful refresh. Native asynchronous PostgreSQL replication applies changes continuously but can also lag. | Display the replication method, last successful application or refresh time, observation time, errors and freshness threshold. Distinguish a checked worker from successfully copied data. | Interrupt updates to a destination and confirm that old data remains labeled stale. A failed or missing measurement must never display as zero lag. Verify source reads when current data is required. |
| Replication monitoring | Every destination can fail or recover independently. | Retain target-specific state and alerts. Make the overall status reflect degraded required targets without hiding healthy ones. | Fail one destination while another remains healthy. The healthy destination must continue when the mode permits, and the failed target must retain its own error and recovery history. |
| Provider compatibility | Table eligibility, provider capabilities, selected mode, plan and topology allowance all affect whether a deployment is permitted. | Maintain a tested compatibility matrix and enforce it server-side at creation, resume and relevant configuration changes. Explain why an action is disabled. | Cover same-provider and cross-provider pairs, native versus snapshot mode, unsupported tables, missing permissions and inactive or changed plans. A plan upgrade cannot substitute for missing database capability. |
| Routing readiness | A destination must already contain the correct, authorized and sufficiently current data for the operation. A topology link alone is insufficient. | Connect routing eligibility to verified table identity, deployment state, ownership and requested consistency. Invalidate routing state when these change. | Remove or replace a target table, stop a policy and change credentials during reads. The gateway must refuse the unsafe target or use an authorized fallback satisfying the request. |
| Promotion | Promotion is a planned handoff of an explicitly confirmed table and destination. | Retain exact table confirmation and destination identity checks. Clearly state supported modes and source reachability requirements. Verify writer fencing and the final write destination. | Wrong-table, wrong-target, stale-target, source-unreachable and interrupted-handoff cases must not silently establish a new writer. Verify that only the intended destination accepts writes after a completed handoff. |
| Physical row counts | Mirrors, typed history and copies awaiting cleanup can make stored counts exceed logical records. | Label logical records, public physical rows and retained internal storage separately. Show count timestamps and cleanup progress. Explain each metric's scope. | Compare a known data set before, during and after a move with multiple copies. Cleanup must remove only verified obsolete copies. Do not infer logical duplicates or delete rows solely from a higher physical count. |

### Repository evidence

- [Table sharding](table-sharding.md) describes source write fencing, visible copy progress, verification before activation and preservation of original relations. Keep these gates intact across all gateway and SQL entry points.
- [Colocated sharding](colocated-sharding.md) describes family compatibility and per-connection checks. [Coordinator recovery](atomic-coordinator.md) explains why a pending family operation can block reads.
- [Replication](replication.md) distinguishes native PostgreSQL replication from [gateway snapshots](../backend/replication_snapshot.go). Snapshot work currently has a 10,000-row and 8 MiB COPY-data limit per table. Include these limits in compatibility checks and customer messages.
- [Promotion](../backend/promotion.go) requires confirmation, the exact schema-qualified table name and a selected target. The reviewed path requires a single healthy native asynchronous destination and a reachable source so it can fence writes. This is not an automatic response to losing the source.
- [Gateway routing](../backend/gateway_routing.go) checks replication membership and freshness before selecting eligible replicas. [Routing tests](../backend/gateway_routing_test.go), [table query tests](../backend/gateway_table_v2_test.go) and [snapshot tests](../backend/replication_snapshot_live_test.go) are starting points for the expanded acceptance scenarios.

### Customer behavior to preserve

1. Setup explains eligibility, placement and failure consequences before confirmation.
2. Online initialization serves the original table while copies are private. All modes gate access to new shards until verification and activation finish.
3. Active operation reports target-specific freshness and distinguishes logical counts from stored copies.
4. A fault produces an actionable unavailable, stale, conflict or recovery state. A status refresh must not imply recovery without supporting evidence.
5. A move or promotion verifies the destination and controls the writer before reporting completion.

Treat additional copies and replication as separate capabilities. Neither should be presented as a substitute for backups or as proof that every operation survives a database failure.

## 9. Keep applications operational during initial sharding

### Requested outcome

The table selected under Policies should remain usable while its rows are distributed. Define availability for the selected table's reads and writes separately from availability of unrelated tables and databases.

The [migration API](../backend/table_sharding_api.go) accepts one confirmed mode. [Online initialization](table-sharding.md#online-initialization) serves the original table through the v1 Table API during copying. The worker installs transactional triggers before scanning keys. Each committed change replaces a dirty key's token. An older replay cannot acknowledge a later change. This reconciles final row state without publishing intermediate transactions. Raw SQL and legacy record routes have different semantics.

### Availability by mode

| Mode | During the bulk copy | Cutover requirement |
| --- | --- | --- |
| Existing maintenance migration | Source writes are frozen and application gateway access to the migrating logical table is gated. | Verify and activate all required members before directing application traffic to the shards. |
| Online preview | Supported Table API requests, source Workspace operations and gateway SELECTs use the source during copying and verification. | Activation waits have a five-second request budget. A provider failure after source commit can keep traffic gated across retries. |

Use a unique table name during the transition. A physical database pin must be refreshed after activation. Before activation, ordinary PostgreSQL writes have no cross-cutover retry receipt. Verify an uncertain result before resubmitting a mutation.

### Verification criteria before general availability

1. Persist a migration record with tenant, cluster, source identity, full family, schema fingerprint, generation, progress and the authoritative serving location. Distinguish source-serving migration from shard-ready operation.
2. Route selected-table reads to the complete authoritative source during copying. Never merge partially copied public tables into a successful result. Review every gateway and SQL route, not just the Policies view.
3. Prove the capture boundary is gap-free under concurrent transactions. Verify inserts, updates, deletes and placement-key changes converge to the committed source state across the whole family.
4. Copy into separate staging relations while the source remains authoritative. Do not publish the current fenced replacement tables over a live source. Preserve source grants, constraints and behavior required by supported clients.
5. Verify replay and conditional acknowledgement under high contention. Set limits for journal growth, lag and provider load. If capture cannot stay durable, stop advancement and retain source authority.
6. For cutover, fence competing executors and writers, drain in-flight mutations and establish a final watermark. Apply and verify through that boundary before atomically changing the family's routing generation. Prevent old gateways and direct source clients from continuing to write to the former authority.
7. Recover interrupted copying, replay and cutover from durable decisions. Before cutover, abandoning staging can leave source service intact. After new writes reach shards, returning to the old source requires reconciliation or reverse replication.
8. Give unrelated customers and tables independent resource budgets. Audit cluster-wide admission and recovery barriers so an online migration cannot silently become a cluster-wide outage. Retain barriers needed for existing consistency guarantees until a narrower design is proven.

Gateway-only application writes can simplify capture, but a journal must still be durably linked to committed source changes. Client-side dual writes alone do not establish that link. Supporting direct provider writers requires a capture mechanism that sees their committed transactions too. Native replication infrastructure in this repository does not by itself implement a change stream that redistributes rows into sharded destinations.

### Policies behavior

Policies shows the selected mode, source service during copying, progress and the final switch. Add capture lag and a recovery action for stalled jobs. Keep “Ready” reserved for the verified active routing generation.

### Acceptance evidence

Run continuous reads and writes against a populated standalone table and a related family during copying, replay, verification and cutover. Include deletes, hot keys, changed placement keys, transaction rollback, source schema changes, provider interruption, gateway restart and competing executors.

Every acknowledged write must survive at the final owners. Reads must follow the documented consistency model and never return partial migration results as complete. Retries must not duplicate effects. At cutover there must be one authoritative write location. Unrelated healthy workloads must remain within an agreed latency and error budget.

Record maximum cutover delay and recovery time. Test failed capture and log-retention exhaustion explicitly. Online migration remains unavailable on provider/table combinations that cannot meet the chosen mode's requirements.

## Recovery evidence and its limits

The [December 24 RDS rehearsal](rds-recovery-result-2026-12-24.md) records an actual point-in-time restore and read-only verification. It supersedes any older statement that no RDS restore had been demonstrated.

The restored instance had no customer records, custom tables, saved provider credentials, MFA secrets or managed backup artifacts to exercise. The rehearsal did not prove off-host key recovery, restoration of filesystem artifacts or total-host-loss recovery. Its interrupted duration is not a measured recovery-time objective.

The [populated local rehearsal](gateway-rehearsal.md#recovery) adds synthetic tenants, provider state, backup artifacts, a separate test key and recovery timing. Real secret custody and replacement-host recovery remain open.

## Implementation backlog

| ID | Deliverable | Priority | Completion evidence |
| --- | --- | --- | --- |
| HA-01 | Supported multi-instance serving and worker topology | P0 | Concurrent startup, unique job claims and takeover pass in staging. |
| HA-02 | Redundant serving targets, readiness and deployment draining | P0 | Process and host loss drills meet agreed recovery targets. |
| SEC-01 | Tenant access regression matrix | P0 | Every listed resource rejects cross-tenant access on all serving instances. |
| SEC-02 | Encryption-key custody and rotation procedure | P0 | Populated credential recovery succeeds without the original host. |
| CONS-01 | Operation guarantee matrix and distributed recovery drills | P0 | No false success, duplicate effect or incorrect API visibility under injected failures. |
| ROUTE-01 | Routing correctness suite across multiple gateways | P0 | Moves, policy stops, revoked access and ambiguous targets behave as specified. |
| REC-01 | Complete populated restore rehearsal | P0 | Data, relationships, isolation, artifacts and secrets verified with timed evidence. |
| SCALE-01 | End-to-end load report and capacity limits | P1 | Reproducible workloads identify sustainable load and overload behavior. |
| ISO-01 | Fair admission and dependency isolation | P1 | Failing-provider and noisy-customer drills preserve unrelated service. |
| OPS-01 | Request-path dashboards and operational alerts | P1 | Operators can identify which hop failed and trace a pending recovery. |
| EXIT-01 | Export, reconstruction and writer cutover procedures | P1 | An example application runs independently after the documented exit. |
| DATA-01 | Family compatibility and deployment readiness gates | P0 | Unsupported or changed schemas are rejected and partial migrations cannot serve as ready tables. |
| DATA-02 | Copy-count and owner-failure guarantees | P0 | One-copy and multiple-copy failure drills match documented read and write outcomes. |
| REPL-01 | Destination freshness and compatibility checks | P1 | Native and snapshot targets report independent freshness, errors and eligibility. |
| PROMOTE-01 | Confirmed, fenced table handoff | P0 | Invalid and interrupted promotion cases cannot silently create a second writer. |
| DATA-03 | Distribution, physical counts and cleanup visibility | P1 | Skew and additional copies are explained using timestamped metrics and verified cleanup evidence. |
| ONLINE-01 | FIRST PRIORITY · Initialize the selected table while Pollybase keeps serving application reads and writes | P0 for online initialization | Continuous workload and crash-recovery drills preserve acknowledged writes, complete reads, unrelated service and one authoritative writer within the agreed cutover budget. |
| PERF-01 | Versioned metadata and policy caches | P2 | Measured benefit plus stale-state, isolation and revocation coverage. |
| GEO-01 | Regional gateway placement and failover | P2 | Latency improvement and consistency behavior demonstrated across regions. |

Complete ONLINE-01 recovery and sustained-load testing first. Verify HA-01 in staging before running HA-02 host-loss drills. Run the P0 isolation, routing and recovery checks as gates for the new topology. Use load measurements to prioritize caches, autoscaling thresholds and regional gateways.

## Release evidence to retain

For each drill, retain the release identifiers, configuration, synthetic workload, fault timeline, redacted results, expected result, actual result and cleanup confirmation. Assign an engineering owner and reviewer to each backlog item. A checked-in implementation or a health response alone does not close an item.

This review adds an improvement plan only. It does not enable redundancy, change account limits or certify the current production deployment.
