# Cluster infrastructure

The Infrastructure settings tab follows the supplied tier-card, edge-routing and Disk & pooler layout.

GET /api/clusters/<id>/settings returns the active tier, requested tier, configured provider pool limit and ready built-in database allocations for the authorized cluster owner.

PATCH on the same endpoint accepts one change at a time:
- requestedInfrastructureTier is shared_micro, shared_small, shared_medium, dedicated_standard, dedicated_core, dedicated_plus, enterprise_mesh, enterprise_scale, custom or an empty string to cancel. This records a request. It does not bill the user or provision compute.
- poolMaxConnections is an integer from 1 to 10. The default is 2. The backend reads it from PostgreSQL when opening provider connections. Existing cached pools are evicted after a change. In-flight requests may finish on their current connections.
- storage contains databaseId and capacityBytes. Resizing locks the account storage allocation, checks stored usage and the shared account allowance, and updates the managed database and connection allocation in one transaction.

The UI's Save infrastructure action submits the changed resource settings. Individual changes are committed separately. If a later change fails, earlier successful changes remain saved and the UI refreshes the current server values.

Starter Edge is active by default. The [compute estimates](proposed-compute-pricing.md) show the monthly pooled rates and dedicated rates based on 730 hours in Singapore or Tokyo. Billing, dedicated-compute activation and edge-region provisioning are not implemented. The active tier remains Starter Edge after a request.

The dashboard Compute fact and Infrastructure active-compute label read the server's active compute policy. They no longer substitute the connected database count. Settings returns `infrastructure.compute` and `computeReady`, derived from the stored active tier. Pending upgrade requests never grant capacity.

Starter Edge admits five simultaneous cluster data requests on Developer, seven on Pro and nine on Business or Enterprise with the existing 15-second HTTP context deadline. This is an initial application safety limit, not a benchmark or CPU/RAM allocation. Admission uses PostgreSQL transaction advisory locks and expiring request leases, shared across gateway instances using the same metadata database. It covers SDK gateway routes, direct sharding routes, PollyDB record routes and dashboard database exploration. Settings remain accessible when capacity is busy. Excess requests receive HTTP 429 and Retry-After 1. Leases are released after completion and expire after 20 seconds following a crash or failed cleanup. Cancellation is cooperative. Existing global service/account guards can impose stricter limits.

Only Starter Edge is currently provisioned. Unknown active tiers fail closed. Enabling paid tiers requires trusted billing/provisioning to activate the tier and capacity validation before activation. Customers cannot activate compute through the settings PATCH route. Background replication, migrations, automation and native SQL infrastructure have separate execution controls and are outside this request-concurrency allowance.

Strict tenant CPU and memory isolation requires a separate workload boundary, such as one ECS task/container per cluster with CPU and memory limits, plus trusted cluster-to-task routing. These local changes do not create AWS tasks, resize EC2/RDS, or assign CPU/RAM within the shared Go process. Gateway container limits also do not allocate CPU on an external provider database. AWS still requires deployment of the updated backend and frontend.

Verification includes `TestComputeDistributedAdmission`, enabled with a local-only TEST_COMPUTE_DATABASE_URL. It races twelve admissions across two independent gateway database pools and checks the five-slot ceiling, retryable rejection, owner/cluster isolation, expired-lease recovery, release and unchanged entitlement after an upgrade request.

`node scripts/compute-limits-http.cjs` verifies the live local Next.js-to-Go routes using disposable fixtures, including forwarded Retry-After, settings access during saturation and release after an admitted request.

Only application-managed pooling is implemented. Transaction, session and statement proxy modes are not exposed as working options. Physical disk and WAL occupancy are shared host metrics and are not mixed into the customer document-allocation bar.

Existing and new clusters receive schema defaults on backend startup. The backend and frontend changes must both be deployed for AWS. Local changes were tested with disposable fixtures using scripts/infrastructure-config-http.cjs.

The compute catalog has ten choices. Tiers outside the active plan are disabled. Eligible tiers can be requested at the displayed estimates, subject to confirmation. Their CPU and memory labels describe requested capacity, with no change to the active allocation until provisioning is confirmed.

The storage bar uses accountStorage.limitBytes from sharedStorageLimit, including active/trial subscription status and an explicit storage override when present. The Pro default is 3 GB. The visible allocation field remains the capacity of that individual built-in database.

Segments are Database (actual document bytes across the account), Reserved (unused database allocation), Backups (private managed backup bytes), and Available space (allowance minus database allocations and managed backups). Actual used bytes equal document bytes plus backup bytes. Reserved capacity is not counted twice. The allowance is shared across clusters. WAL and system overhead are not customer document charges and are not fabricated as segments.

Provider-pool ceilings now follow the owner's active/trial subscription: Developer 2, Pro 4, Business Basic 6, Business Pro 8 and Enterprise 10 per registered database across all gateways sharing the metadata database. Missing, inactive and unknown subscriptions receive the Developer allowance. Settings writes validate the ceiling. Reads show the effective clamped setting. Runtime provider connections read the subscription and clamp the stored preference on every open. Cached pools with an older effective limit are removed; existing requests may finish.

Each pooled PostgreSQL socket reserves a slot before dialing and keeps it until close. Idle connections become eligible for retirement after 1.5 seconds, with checks every half second. Active sockets renew every 10 seconds. A crashed gateway’s reservations expire after 30 seconds. If renewal fails, the gateway closes the socket before expiry under normal scheduling. Settings reports the cluster-wide reservation count in `sharedProviderSlots`. The detailed `pooling` snapshot describes only the responding gateway.

Roll out the backend to every gateway before relying on this limit. Older processes do not participate. Separately registered connections to the same host have separate budgets. Reserve additional capacity for control, provisioning, replication and other clients outside the provider pools.

The storage bar groups all database capacity under Database allocation, including actual documents and unused reserved capacity. The allocated headline includes database allocations and managed backups. The actual stored amount remains separate. The allocated and stored numbers are not added together.

Local verification includes scripts/infrastructure-plan-limits-http.cjs for persisted settings, rejected over-limit requests, trial/inactive subscriptions and downgrade behavior.

The storage bar now has one segment per named PollyDB partition, plus backups and available space. Partition labels follow account creation order among active partitions. The expandable storage list includes names, allocated capacity, stored data, free capacity and quota-bounded resize inputs. Changes in other owned clusters are sent to the relevant cluster's settings route. Reductions are submitted before increases when reallocating capacity.

When the account allowance drops below allocations plus managed backup usage, PollyDB record reads/writes and managed SQL queries return 423. Quota-recovery deletion and resizing remain allowed. Data is retained and access resumes when within quota. Freeze status is computed from the current subscription, so it does not depend on a background task. External database connections are unaffected.

Compute upgrade request eligibility now follows the effective active/trial subscription. Developer has Starter Edge only. Pro adds Shared Micro, Shared Small, Shared Medium and Dedicated Standard. Business Basic adds Dedicated Core. Business Pro adds Dedicated Plus and Enterprise Mesh. Enterprise adds Enterprise Scale and Custom. Missing, inactive and unknown subscriptions fall back to Developer eligibility. GET settings returns eligibleComputeTiers and computeTierRequirements. PATCH settings rejects ineligible requests with HTTP 403, while cancellation is always available. This unlocks selection and upgrade requests, not checkout or automatic activation. See scripts/compute-eligibility-http.cjs for disposable local HTTP coverage.
