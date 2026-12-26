# Infrastructure improvements and release gaps

This review covers the local implementation and earlier read-only RDS checks. It is not a full production, billing or security certification.

## Implemented

The Infrastructure settings tab now shows:
- A four-item summary of gateway access, compute tier, registered databases and PollyDB usage.
- The persisted Starter Edge tier, gateway endpoint reference and supported capabilities.
- A Disk & pooler section with decimal storage units, allocation usage and remaining capacity.
- Per-database built-in storage allocations for the same cluster and owner.
- Cluster-wide provider slot reservations and a separate local pool snapshot, both scoped to the cluster and owner.
- A shared-host monitoring section that explains the availability of WAL and physical disk metrics.
- Skeletons for values while labels remain visible, refresh and URL-persisted tab selection.

Pool counts are snapshots. Each registered database has a connection budget shared across gateways. Pooled PostgreSQL sockets, including isolated PollyDB record connections, reserve slots until close. Separate provisioning and metadata service pools are excluded. See [Cluster infrastructure](cluster-infrastructure.md) for lease timing and rollout details.

## Prioritized gaps

### 1. Connect host monitoring

WAL exists on PostgreSQL RDS. Earlier read-only checks could read cumulative pg_stat_wal generation statistics but the application role could not call pg_ls_waldir. Current WAL disk occupancy, free storage and provisioned physical capacity are absent from the settings API.

Add an operator-facing monitoring collector with narrowly scoped CloudWatch read access and a configured DB instance identity. Include observation timestamps and unavailable/stale states. Keep shared host telemetry separated from individual customer allocations. Do not substitute cumulative WAL generation for current disk usage.

### 2. Validate the complete AWS deployment

Earlier checks found that the local installation had built-in database allocations while AWS had none. A successful health endpoint does not verify complete account, OAuth, query, write or recovery behavior. Release the same backend/frontend version and verify the deployed workflow with a disposable account and database. Preserve encryption and MFA keys when transferring existing data.

### 3. Prove recovery

The project has backups and deployment tooling. Evidence of a successful production restore rehearsal was not established in this review. Rehearse an RDS restore and restoration of backup files plus encryption keys into an isolated environment. Verify that restored credentials decrypt and representative records can be queried. Record observed recovery time and data recovery point.

### 4. Measure limits and availability

The deployment guide describes a single-host staging layout with one application failure point. Dedicated tier provisioning, customer-selectable edge regions and regional failover are not implemented by the infrastructure page. Measure concurrency, timeouts, pool pressure, memory, disk and tail latency before setting customer limits or promising availability. Native SQL infrastructure needs its own coordinator/worker availability plan.

### 5. Complete advertised integrations and billing

The cluster settings integration cards currently open an informational dialog stating that the adapters require a separate backend. These are not configured Slack, PagerDuty or Datadog integrations. Implement and test actual delivery, or label them as planned before release. The new-cluster flow says paid selections are requests until billing is available. Paid infrastructure selection should remain unavailable until both provisioning and billing are functional.

### 6. Finish SDK release verification and private source recovery

The SDK sources and archives remain local. Swift and Flutter toolchains and full Django integration were not verified in this session. Package publication and ownership still need to be configured and tested. Keep encrypted, versioned private copies of backend, SDK and deployment sources because these directories are Git-ignored.

## Verification

Go test suite, including cluster/owner pool isolation, passes. PostgreSQL storage defaults and ownership queries were checked in the preceding implementation. Component markup checks verify static labels during loading, skeleton values, decimal byte formatting, usage percentage, per-database allocations and pool rows. Next.js links and icons were mocked in that isolated render test.

Browser visual verification and live AWS deployment remain outside the completed local checks.

