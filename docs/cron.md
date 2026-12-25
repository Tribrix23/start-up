# Cron SQL jobs

Cron appears below Automation in the Orchestration navigation. Automation stays
event-driven; Cron runs persisted SQL jobs at time-based UTC schedules.

The Rules and Runs views match Automation. Create jobs asks for a name, policy
or PostgreSQL database (including a policy member), a
five-field cron expression (with presets), SQL, and explicit recurring approval.
PostgreSQL, Supabase and Neon targets are supported. Selecting a policy approves
all its databases; there is no execution-database selector or SELECT-only scope.
Job creation is the recurring approval. Scheduled execution does not show another
confirmation popup. Exact membership is frozen at creation and revalidated.

SQL uses the existing Data Workspace engine, not arbitrary PostgreSQL execution:
SELECT supports its catalog-aware grammar with up to 500 returned rows. INSERT
uses literal values; UPDATE and DELETE require WHERE and match at most 100 rows.
Supported ALTER TABLE ADD / RENAME / DROP COLUMN statements use the existing
policy schema handlers once for the complete member set. Existing restrictions
on sharded columns still apply (nullable scalar additions without defaults;
renaming/dropping existing managed columns requires a migration). Arbitrary
functions/procedures and other unsupported SQL remain excluded. Returned row
contents are discarded; the run history records execution status and summaries.

Before a data-changing run starts, Cron checks that its target table is accessible
on every execution database. A missing table stops the entire run before writes
begin and the failure names the database and table. This catalog preflight does
not make separate database commits atomic or prevent concurrent DDL failures.
Runtime failures identify the failing database and pause write jobs for review.

Create/delete/run actions use the shared top-right notification host. Deletion
closes the dialog after the DELETE commits, then refreshes the list. The mutation
stays busy through refresh and invalidates older polls, preventing stale rows or
focus restoration from reopening a confirmation dialog. Run history is retained.

Ordinary table inserts, updates and deletes run on each approved database.
Managed sharded inserts go through policy routing once, rather than broadcasting
duplicate logical inserts. Updates/deletes inspect all approved shard databases,
deduplicate mirrored logical keys in a per-run context, and use the versioned
write gateway to update their owners. Earlier jobs which explicitly targeted one
database retain their stored scope; newly created policy jobs always cover the
whole policy.

The database group includes every connected PostgreSQL database. Selecting one
loads its accessible public tables and separates directly writable tables,
tables requiring their owning policy, and tables without write permission.
Policy-required tables include managed shard projections and protected reference
tables. The UI provides a shortcut to their owning policy.

Direct database jobs may modify ordinary tables even when that database belongs
to a policy. Ownership, table privileges, metadata ownership and remote policy
guards are inspected at creation and again before execution. Managed tables
still require the policy. A private execution context scoped to user, cluster,
database and table permits the existing SQL engine to run the approved ordinary
table statement; regular Explorer HTTP requests retain their policy checks.
Enrolling a table in a policy after creating a direct job prevents that queued
job from modifying it. Read-only SQL on a single database can inspect managed
tables without approving policy-wide writes.

Creation, manual execution, pause/resume and deletion require the authenticated
owner and the account's existing destructive-action/MFA checks. Explicit approval
is durable authorization for the stored query and target set until paused or
deleted. The worker supplies an unexported in-process authorization context when
calling the existing write handlers; browser headers cannot issue that context.
No login cookie or MFA token is stored in a job. Ownership, PostgreSQL adapter,
policy state and exact membership are checked again before execution. Recreate a
job after membership changes to approve the new target set.

The database transaction that enqueues a scheduled occurrence also advances its
next occurrence. Row locks and SKIP LOCKED allow multiple scheduler processes.
A queued/running execution prevents overlapping deliveries for that job. Busy
occurrences are skipped. After downtime, a due job gets one catch-up execution;
the scheduler does not replay every missed occurrence. Schedules cannot use
seconds, @every, @reboot, embedded timezones or impossible future dates.

A session advisory lock protects each run. A running record left by an interrupted
worker is marked failed and its job paused when its lock becomes available.
Failed write runs also pause their job. Verify database state before resuming;
writes are never silently retried after a crash or uncertain commit.
A job runs targets sequentially; success on one target
cannot be rolled back if a later target fails. Each run has a two-minute budget
and the existing per-query timeouts. Paused clusters do not enqueue/execute work.
Pausing a job cancels queued runs; an already executing statement can finish.
Deletion waits for running work and preserves run names/history via ON DELETE
SET NULL. The UI shows the latest 100 runs; older rows remain in the database.

Verification: use a disposable TEST_DATABASE_URL and run
`go test -run 'TestCronSchedulesAndSQL|TestOperationsLive/cron_jobs' -v .`
from backend. Tests cover time delivery, deduplication, read/write execution,
ownership, pause/delete history, changed policy membership and interrupted writes.
