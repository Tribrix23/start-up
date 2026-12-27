# Gateway routing, recovery and capacity rehearsal

## Routing

Table API discovery collects eligible tables. An unpinned duplicate returns 409. Combining a database ID and collection ID returns 400. An absent pinned resource returns 404. If a provider catalog fails, an unpinned lookup returns 503 because the remaining match may be ambiguous. A valid explicit pin can still use the available provider.

For ordinary PostgreSQL tables the gateway carries the relation OID and a digest of the encrypted credentials internally. It rechecks the binding and the table's reservation after taking the provider lock. Online sources must still be in the same active pre-cutover operation. A stale request must rediscover its target. After a reconnect, replacement or activation, start pagination again if an old cursor is rejected. Clients upgrading from an earlier version can also need a fresh first page.

Automatic replica reads now require a live replication edge. A stopped routing edge excludes replica routing. After connecting, the gateway checks the subscription in the provider transaction and rechecks the job, target, source and routing rules in the control store. If the replica is ineligible, the read can use the authorized source. Strong reads bypass replica selection. Writes never fall back to a replica.

These checks narrow the window for stale decisions. They cannot make control and provider transactions atomic. Repeat interrupted promotion, routing-policy changes and shard-owner moves across deployed hosts and verify the actual destination, returned revision and authoritative record count. Keep the request key unchanged during [write reconciliation](gateway-safeguards.md#write-outcomes).

## Recovery

The isolated test used a parent process holding an independently generated test key. One child created two tenants, a control database and two provider databases on a second PostgreSQL server. It wrote checkpoint **1001** through the HTTP gateway for each tenant and captured both managed and filesystem archives. It then took quiescent PostgreSQL dumps. Both original servers and the first gateway exited.

A fresh child initialized replacement servers and restored the three dumps. It decrypted the recovered provider credentials, updated the disposable ports and trust roots, and issued new fixture API tokens. Both tenants retained the parent and two related child rows. Both rejected an invalid foreign key. The new gateway replayed each acknowledged checkpoint and returned one matching row per tenant. Each archive was authenticated and decoded. A different tenant could neither read the record nor open the backup.

| Measured phase | Elapsed |
| --- | ---: |
| Source setup, fixture writes, archives and dumps | 40.095 s |
| Replacement server initialization, restore and checks | 39.405 s |
| Entire local rehearsal including teardown | 84.20 s |

The fixture used clean shutdowns with no concurrent writes during capture. Both children ran on the same machine. Independent cloud secret custody, regional loss, point-in-time reconciliation under load, MFA, DNS cutover and recovery of all production integrations still require separate drills. Treat these durations as fixture timings only. See the [release gates](gateway-safeguards.md#release-gates).

## Capacity

A local Windows run used Go 1.27.0, eight logical CPUs and PostgreSQL 19.0. One control server and a separate provider server used TLS. Each of four synthetic tenants had a separate database with 10,000 initial rows and 128-byte payloads. Requests went over loopback HTTP to one or two serving processes. Each cluster used the Starter Edge two-request compute allowance. The benchmark distributed requests between processes and did no automatic retries. It mixed 80% ten-row first-page reads and 20% keyed single-row inserts. There was no WAN, external load balancer, sharding or concurrent migration in this workload.

The first line is warm-up. Latencies below are milliseconds at p50 / p95 / p99 for successful operations. Admission covers the compute lease wait. The end-to-end times also include the gateway slot wait, provider access and response transfer. Throughput counts successful requests only.

| Processes | Tenants | Clients | Requests | OK/s | Read ms | Write ms | Admission ms | 429 |
| ---: | ---: | ---: | ---: | ---: | --- | --- | --- | ---: |
| 1 | 1 | 1 | 50 | 28.0 | 16 / 65 / 175 | 17 / 526 / 526 | 1 / 10 / 23 | 0 |
| 1 | 1 | 2 | 250 | 58.2 | 27 / 78 / 168 | 26 / 63 / 205 | 3 / 10 / 28 | 0 |
| 1 | 1 | 8 | 250 | 63.0 | 25 / 590 / 1017 | 28 / 952 / 1580 | 3 / 611 / 1208 | 0 |
| 1 | 4 | 8 | 400 | 114.5 | 47 / 147 / 633 | 43 / 104 / 540 | 4 / 13 / 31 | 4 |
| 2 | 1 | 2 | 250 | 48.0 | 19 / 45 / 235 | 19 / 107 / 350 | 2 / 5 / 20 | 0 |
| 2 | 1 | 8 | 250 | 52.1 | 23 / 685 / 1143 | 20 / 749 / 963 | 2 / 665 / 983 | 2 |
| 2 | 4 | 8 | 400 | 49.2 | 26 / 341 / 2289 | 24 / 324 / 2619 | 2 / 10 / 21 | 0 |
| 2 | 4 | 16 | 400 | 102.3 | 32 / 439 / 772 | 34 / 517 / 1015 | 3 / 172 / 668 | 4 |

Across 2,250 measured requests, 2,240 succeeded and 10 received retryable 429 responses. All 447 acknowledged inserts reconciled with the provider row counts. In a separate check, holding both compute slots on one tenant produced a 429 in 1.502 s. A different tenant remained available. The first request after releasing the slots succeeded in 469 ms.

**Interpretation.** A single busy tenant spent much of its tail latency waiting for its two compute slots. Raising client concurrency from two to eight increased that wait substantially. With four tenants and two processes the first eight-client run had slow outliers even though admission was fast. Measure provider acquisition and connection turnover before adding hosts. These short sequential samples shared a machine with other tests and included cold pools. They cannot predict concurrent user counts or justify an autoscaling rule.

### Repeatability and operating limits

| Run | Successful / attempted | Retryable 429 | Inserts verified | First success after release |
| --- | ---: | ---: | ---: | ---: |
| Initial | 2,240 / 2,250 | 10 | 447 | 469 ms |
| Repeat with competing test jobs | 2,185 / 2,250 | 65 | 439 | 217 ms |
| Standalone | 2,233 / 2,250 | 17 | 446 | 15 ms |

In the last two runs we also revoked a key after both processes had served that account. Both denied the next request while continuing to serve a different account. Each run released the deliberately saturated compute slots after observing a bounded retry response.

The standalone run produced the following results under the same workload. Times are in milliseconds at p50 / p95 / p99.

| Processes | Tenants | Clients | OK/s | Read ms | Write ms | Admission ms | 429 |
| ---: | ---: | ---: | ---: | --- | --- | --- | ---: |
| 1 | 1 | 1 | 26.4 | 20 / 97 / 157 | 19 / 483 / 483 | 2 / 11 / 12 | 0 |
| 1 | 1 | 2 | 61.5 | 23 / 80 / 160 | 23 / 82 / 103 | 2 / 10 / 26 | 0 |
| 1 | 1 | 8 | 53.3 | 24 / 704 / 1241 | 25 / 685 / 1412 | 3 / 498 / 1213 | 2 |
| 1 | 4 | 8 | 125.8 | 46 / 130 / 417 | 43 / 106 / 451 | 3 / 11 / 26 | 4 |
| 2 | 1 | 2 | 52.0 | 16 / 29 / 630 | 16 / 28 / 56 | 2 / 4 / 10 | 0 |
| 2 | 1 | 8 | 58.1 | 16 / 735 / 1652 | 16 / 342 / 1019 | 2 / 453 / 1196 | 2 |
| 2 | 4 | 8 | 29.9 | 20 / 514 / 2594 | 19 / 334 / 2621 | 2 / 8 / 22 | 0 |
| 2 | 4 | 16 | 52.9 | 34 / 854 / 1400 | 32 / 739 / 4371 | 3 / 216 / 938 | 9 |

For this fixture, start with two in-flight operations per Starter Edge cluster. At eight clients per cluster, p95 admission exceeded 450 ms on both configurations. A second process did not increase the shared compute allowance. With four tenants the single-process peak of 125.8 successful requests per second included rejections. Two processes at 16 clients reached 4.37 seconds at write p99. Treat that tail latency as an open scaling issue. Compare provider lease contention, idle pool handoff and control-store time before raising concurrency. No customer plan limits changed.

## Repeat the tests

Use a private source workspace with Go and PostgreSQL binaries installed. The fixtures create and remove local PostgreSQL instances. Run from the backend folder in a fresh PowerShell session. Adjust the binary path to the installation.

```powershell
$env:TEST_REPLICATION_POSTGRES_BIN = 'C:\Program Files\PostgreSQL\19\bin'
go test . -count=1 -v -run '^Test(GatewayRouteChanges|GatewayWriteReceipts|ReplicationNativeLive|GlobalShardSelectLive|OnlineTableInitialization|ColocatedGatewayZeroPrepared|TableQueueBounds)$'
go test . -count=1 -v -run '^TestPopulatedRecovery$'
$env:POLLYBASE_BENCHMARK = '1'
go test . -count=1 -v -run '^TestGatewayCapacity$'
```

## Staging

Use only a dedicated staging cluster with the existing `ha_probe` table, integer ID 1 and marker `ready`. Inject `STAGING_CLUSTER_URL` and a scoped `STAGING_READ_KEY` from the staging secret store. From the private release root run `node deploy/check-capacity.mjs`. The probe uses strong reads over HTTPS and validates the marker. It runs 60 reads each at concurrency 1, 2, 4 and 8 with two seconds between levels. It stops starting requests on an error and skips further levels at p95 of one second or higher. These are conservative probe limits, not customer SLAs.

For a production capacity decision, repeat warm runs on matching instance sizes and regions. Record CPU, memory, provider checkout time, available sockets, database queueing and latency separately. Include sharded scans and coordinated writes on disposable staging data. Set the operating limit below the first sustained latency or error-budget breach and repeat with one host drained. A short successful read probe alone does not establish write capacity.
