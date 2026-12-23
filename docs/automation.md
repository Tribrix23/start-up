# Event-based automation

Automation runs a read-only policy health check after a selected committed event:

- `policy.changed`: a saved policy's configuration changes, including its
  database membership. Canvas coordinates and port layout are ignored.
- `database.status_changed`: a policy member's recorded connection status changes.
- `database.connection_changed`: a member's host, database name, adapter or
  encrypted connection credentials change.
- `policy.activity`: any of the above.

The action checks every PostgreSQL connection in the selected active policy.
Connection-status events depend on status updates recorded by Pollybase; this
feature does not independently discover an outage without a connection check or
other status observer. Latency, capacity and other telemetry-only updates do not
queue checks, preventing health-check feedback loops.

Database triggers insert queued execution records in the same transaction as
the event. A rolled-back configuration change cannot leave a queued execution.
Workers drain this durable queue; their one-second polling interval is delivery
plumbing, not a user-facing schedule. New rules wait for future events. **Run now**
creates an explicit manual delivery. Paused rules ignore new events and cancel
queued checks; resume waits for the next matching event.

Workers lease a rule while executing, record the attempt token on the run and
retry interrupted delivery up to three attempts. One rule cannot execute two
health checks concurrently. Completed events are not rescheduled periodically.

Deleting a rule stops its queued checks and detaches all historical executions
using `ON DELETE SET NULL`. Names, event descriptions, results and timestamps
remain in Runs. The UI identifies these entries as **Deleted rule**. Historical
records already deleted by the old cascade cannot be reconstructed automatically.
Deleting the owning cluster removes its automation data. The Runs endpoint shows
the latest 100 executions; rule deletion no longer purges history.

Existing interval/cron rules are converted to `policy.changed` event rules during
schema upgrade. Their schedule fields are cleared and existing history is kept.
Schema application is repeatable after event rules have been created.

Verification: `go test ./...` covers trigger validation. On an isolated
PostgreSQL instance, set `TEST_DATABASE_URL` and run
`go test -run TestOperationsLive/event_automation -v .` from `backend` for event
dispatch, transaction rollback, no-event/no-run behavior, canvas/telemetry
filtering, pause/manual execution, history retention and repeatable upgrades.
