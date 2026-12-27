# Monitoring

Connected PostgreSQL databases are sampled automatically, once an hour. Samples are retained for seven days. The worker uses verified connection
credentials and read-only transactions with bounded timeouts. Paused clusters
are skipped. A shared advisory lock prevents duplicate collection by workers.
An unreachable database records a failed probe. MongoDB collection is not yet
supported and is labelled in the interface.

Overview shows committed and rolled-back transaction deltas and probe health.
Performance shows transaction rates and monitoring-query latency percentiles.
Usage shows database bytes, connections, row activity and cache hits.
Select a database in the storage legend to highlight its share of reported
storage. Select it again to see the total. Only fresh, successful probes
contribute to this total. The connections chart retains older readings
for comparison even when a database stops reporting.

Hover, tap or focus a row activity column to see insert, update and delete
counts for that interval. The 24-hour view groups changes by hour and
the seven-day view groups them into 24 seven-hour intervals. Each change
is counted in the interval containing the later probe. The table below
always shows the full period for each database.

Transaction counters include all activity visible in PostgreSQL statistics,
including monitoring itself. They are not application query counts. Rollbacks
are not an error count. Probe latency is not application query latency.

Counter calculations exclude failed samples, statistics resets, decreasing
counters and gaps longer than 90 minutes. Metrics with insufficient samples
are unavailable. Current gauges are marked stale after 90 minutes.
The selected tab persists as `workspace?=monitoring&option=overview`, `performance` or `usage`.
Time filters support one hour, 24 hours and seven days. The browser refreshes
at most once an hour while visible. Returning focus or visibility only refreshes
when the previous attempt was at least an hour ago.

The authenticated endpoint verifies cluster ownership and network access policy.
It never returns credentials, SQL text or query parameters. Storage is database
size, not the provider's allocated capacity, billing usage or CPU usage.
Slow query groups require separate instrumentation.

Latency charts in Overview and Performance show a separate color per database,
sample details snapped to actual observation times on hover or keyboard arrows, series visibility controls and an
expanded dialog. The connections chart in Usage shares these controls. Reduced-motion settings
disable transitions. Curves interpolate observed values and break at failed
probes or missing observations. The chart follows the selected time range, including for new workspaces.
With hourly collection, the last-hour view may have only one observation;
transaction rates need two observations and may be unavailable in that view. Latency remains the
monitoring query duration.

History is returned and displayed as the latest real observation in each hour.
Older ten-second observations remain stored until normal retention expires, but
are no longer drawn as crowded lines. Single observations appear as points;
lines connect available hourly observations without extrapolating beyond them.
Tooltip timestamps show the selected observation time, never pointer-derived times.
