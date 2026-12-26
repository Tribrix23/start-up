# Related-table transaction coordinators

Colocated related families use **gateway-managed coordination (protocol 2)**.
Existing native managed relationships and their pending operations retain the
prepared-transaction coordinator (protocol 1) documented below. Neither protocol
is an arbitrary multi-statement distributed SQL API.

## Gateway-managed related families (protocol 2)

Prepared transactions are not required. Both tables remain sharded and share
placement by root key; each logical table consumes its own account slot.

1. Exclusive cluster admission and a durable journal fence related writes.
   Provider transactions validate native foreign keys and CHECK constraints.
2. Each provider stages immutable typed history, public row changes and its
   fingerprinted receipt in one transaction. This lets PollyDB account for
   storage without a second writer waiting on the same capacity row.
3. One synchronous control transaction commits the immutable recovery manifest,
   canonical heads, routing moves, idempotency receipts and the commit decision.
   No provider transaction commits before that decision.
4. Providers commit ordinary local transactions. A lost commit acknowledgement
   is resolved using that provider's matching receipt.
5. After a crash, recovery replays unfinished providers from the recorded typed
   versions under per-operation locks. For decisions marked
   `TransactionalHistory`, a rollback also discards staged history. Recovery
   restores that version from the verified manifest before applying the row.
   Older decisions require the previously staged version to exist.
   Committed receipts prevent duplicate
   changes. Missing or mismatched control evidence fails closed. A completed
   operation with missing provider evidence is not blindly replayed.
6. Success requires matching receipts from every participant. API reads hold a
   shared barrier and unresolved decisions block access after a crash. Bounded
   waits return a retryable response; callers retry the same idempotency key.

This provides atomic visibility through Pollybase API barriers. Provider commits
are independent: direct SQL readers can see intermediate changes. An unavailable
provider can keep a committed operation pending until recovery can finish.
The protocol requires durable control/provider storage, retained typed history
and receipts, and trusted provider administrators who do not bypass guards.
It cannot repair database loss beyond available consistent backups.

New colocated writes use protocol 2. Legacy pending jobs keep their recorded
protocol and must resolve with its original requirements. Deployment does not
automatically migrate source tables or enable database server settings.

## Native managed relationships (protocol 1)

The coordinator is integrated with existing managed-table relationships. Atomic
parent cascades and related child inserts, updates and deletes use PostgreSQL
two-phase commit for the physical copies and the canonical control heads. Native
foreign-key and CHECK constraints must pass before a commit decision is recorded.
An atomic RESTRICT/NO ACTION relationship does not downgrade to foreground
publication when there are no dependent changes.

Automatic enrollment of a supported root/direct-child family, shared placement,
group maintenance rebalancing and atomic child reparenting are integrated; see
[colocated-sharding.md](colocated-sharding.md). Source review still protects
unsupported graphs, checks and custom triggers.
The coordinator is not an arbitrary multi-statement distributed SQL API.

## Commit and recovery

1. Cluster admission and an independent job lock prevent competing protocol
   drivers. Admission waits in PostgreSQL's lock queue for up to 1.5 seconds before
   returning busy. A job's time lease expiring cannot override a live driver lock.
2. The job input is saved before staging. A recovery manifest records all affected
   versions and participant IDs. Protocol 1 fingerprints canonical JSON without
   converting large numeric identifiers to floating point.
3. Each participant writes a private receipt inside the same transaction as its
   physical row changes. The control transaction does the same for canonical heads.
4. The complete manifest is durably recorded before preparing participants. Each
   prepared transaction ID contains its job, participant and manifest fingerprint.
   A mismatched restored manifest cannot commit another prepared operation.
5. Only after every participant and the control transaction prepare does the
   journal durably enter `committing`. PostgreSQL triggers prevent reversing that
   decision or changing its input, manifest or identity. Journal transitions force
   `synchronous_commit=on`; participant prepare does too.
6. Recovery commits physical participants first and the control transaction last.
   If the reply to COMMIT PREPARED is lost, a matching committed receipt proves the
   result. A missing prepared transaction without its matching receipt is an
   unresolved outcome, never assumed success. The API remains blocked and the job
   reports that operator restoration/verification is required.
7. Before a commit decision, recovery first durably records `aborting`, then rolls
   back prepared participants. It marks the job failed only after cleanup succeeds.
   An unavailable database leaves the abort pending for recovery.

API SQL reads hold a shared cluster barrier through their provider query. An
exclusive coordinated write cannot begin in the gap between a job check and that
query. Gateway reads are also blocked by unresolved journal jobs after a crash.
Direct provider SQL readers do not participate in this barrier and do not get a
global cross-database snapshot or simultaneous visibility during commit recovery.

Reuse the same idempotency key and body after an uncertain response. Pending jobs
return progress; completed jobs return their recorded version. A confirmed abort
returns a stable failure and requires a new key for a corrected operation. Do not
automatically generate a new key when retrying an uncertain write.

## Protocol 1 operational requirements

The control database and every participant must support prepared transactions,
have capacity available, and have `fsync=on` and `full_page_writes=on`. No atomic
request silently falls back to background execution. Connection roles must be
able to resolve the prepared transactions they create.

Keep receipts, typed history, public data, canonical heads, routing metadata and
the decision journal together in recovery planning. Receipts are retained; there
is no automatic receipt garbage collection. Pending atomic journal entries cannot
be deleted, including through a cascading cluster deletion. Older unresolved jobs
without protocol-1 evidence require operator verification; recovery does not guess.

A logical `pg_dump` does not preserve prepared transaction state. For a quiescent
logical backup, stop admissions, resolve every pending operation, ensure there are
no prepared participants, and capture the control and participant databases while
writes remain paused. Partial/mismatched restores must remain unavailable until
their consistency has been verified. Database loss beyond the durability of the
available backups is not repairable by the coordinator alone.

## Verification

Run these against a disposable PostgreSQL administrator connection with prepared
transactions enabled. The fixtures create and remove uniquely named databases;
they do not modify application tables or server configuration.

```powershell
$env:TEST_DATABASE_URL = '<private local test connection>'
go -C backend test -run '^(TestAtomicCoordinatorLive|TestCascadeLiveRuntime)$' -v -count=1 -timeout=5m .
```

The live tests cover interruption before the decision, rollback after a later
participant rejects a CHECK, native FK rejection without head advancement,
actual commit with a lost reply, idempotent child insert recovery, versioned parent
and child cascades, RESTRICT, an unresolvable missing participant, a mismatched
manifest, competing job drivers, shared read barriers, immutable decisions and
receipt/journal replay after actual `pg_dump` / `pg_restore` into fresh databases.
The restore drill requires PostgreSQL backup utilities on PATH or
`ATOMIC_POSTGRES_BIN`. These tests inject interruptions and create fresh runtimes;
they do not power-cycle the shared local PostgreSQL service or establish AWS
failover behavior.

An optional SQL load drill uses 64 rows, roughly 1 KiB payloads, two physical
copies, four clients, 128 operations, 25% reads, 75% writes and a 50% hot key:

```powershell
$env:POLLYBASE_ATOMIC_LOAD_TEST = '1'
go -C backend test -run '^TestCascadeLiveRuntime$' -v -count=1 -timeout=5m .
```

It logs throughput, p50/p95 latency and retry attempts. It exercises the actual
coordinator, typed storage, constraints and prepared commits on local PostgreSQL;
it excludes HTTP/SDK transport, realistic AWS latency and group rebalancing.
Cluster-wide write serialization remains a throughput limit. It must not be
advertised as parallel family-level execution or a production capacity benchmark.

Latest local drill: **12.54 operations/s**, **327 ms p50**, **597 ms p95**,
128 operations / 128 attempts. This is one synthetic run on a shared development
machine. The earlier immediate try-lock admission run needed 2,874 attempts for
the same operation count; the bounded lock queue removes that retry churn. These
numbers are observations, not deployment capacity or availability guarantees.
