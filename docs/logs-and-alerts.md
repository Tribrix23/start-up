# Logs and alerts

The cluster page loads the latest 200 real events and supports local text and
severity filtering, manual refresh and persistent Logs / Alerts tabs.
It does not poll or run connection checks. Its skeleton matches the event rows.

Events capture database registration, connection changes, topology changes,
network rules, API key lifecycle, alert rules and job state changes for
Automation, Cron, Native SQL, data operations, cascades and backups. Successful
gateway writes are logged from committed idempotency receipts. Read requests
and rejected requests are not recorded by this implementation. Event messages
use an allowlist of metadata; they do not include request bodies, record keys,
credentials, SQL, provider addresses or raw database errors.
Existing cluster creation and database registration facts are backfilled with
their original timestamps. Earlier job and gateway history is not invented.

Up to 50 alert rules per cluster support availability failures, probe duration
in milliseconds, current connections and database size in decimal MB. They
can target all PostgreSQL databases or a specific connection. Rules can be
created, edited, paused, enabled and deleted; deleting a rule keeps its log
history. The all-databases scope includes subsequently registered PostgreSQL
connections. MongoDB monitoring is not supported.

The existing hourly collector evaluates rules when it writes an observation.
Rule creation or editing also evaluates available stored readings from the last
90 minutes, without querying a connected database. Numeric alerts remain in
their previous state after a failed probe; failure never counts as a zero reading.
Repeated violations do not produce repeated firing events. Recovery produces a
resolved event. Out-of-order observations do not overwrite a newer evaluation.
Firing states older than 90 minutes are marked stale. Notifications are in-app;
email, SMS and webhook delivery are not provided.

Authenticated endpoints enforce cluster ownership, connection membership,
network policy and validation. The Next.js write proxy keeps its existing
cross-origin protections. SQL parameters are bound. Rule changes and evaluation
are committed atomically; a per-cluster advisory lock caps concurrent creation.
The live integration test uses a disposable database schema, synthetic stored
observations and no external database probes.

The Go sources are in the locally ignored backend directory, matching this
project's existing layout. Include those sources and schema when deploying.
