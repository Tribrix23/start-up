# Cluster logs

The Logs tab combines the existing cluster event history with sanitized authenticated API request logs. Alert rule creation, editing, pausing and deletion remain in the Alerts tab.

## Live viewer

Live mode requests the newest 100 matching entries every three seconds. Requests never overlap. Refresh pauses when the document or Logs tab is hidden, and reconnects after focus or network recovery. Failed fetches preserve the last successful results and show an error. Pause stops scheduled updates. Loading older history keeps live mode enabled and preserves the original history window and exact PostgreSQL timestamp/UUID cursor. While scrolled away from the top, newly arriving events accumulate behind a Show newest control instead of shifting the reading position. Showing the newest entries merges them with retained history. Only the explicit pause control or a fixed custom range stops scheduled updates.

The viewer supports full-text substring search across safe messages, sources, routes, methods and request IDs, relative or custom time ranges up to seven days, source and severity selection, method/status filters, a clickable activity histogram, and event details with JSON copying. Saved views live in the current browser, scoped by cluster. JSON export contains loaded rows and the queried time window. The browser retains at most 2,000 loaded rows and mounts only the visible table window, with a small overscan. Memoized rows retain their identity when unchanged and share cached date/number formatters. Log filters reuse the application RoundedSelect popover component, including its keyboard behavior and motion. Export does not imply a complete server-side archive export.

`GET /api/clusters/:id/logs` validates authentication, cluster ownership and existing cluster connection restrictions. It accepts from, to, q, sources, levels, method, status, limit, beforeAt and beforeId. Maximum page size is 200. Counts and histogram buckets cover the full filtered time range, independently of pagination. Source/level facets cover the time range before those filters. The source catalog includes the wired Pollybase event categories even when they have zero events in the selected range. These zeros indicate inactive sources, not fabricated history or connected provider-native collectors. Results are ordered by timestamp and UUID. Client merging preserves sub-millisecond ordering.

## Collection and retention

An asynchronous backend collector records authenticated cluster request method, redacted route template, HTTP status, server handling duration and request correlation ID. It rechecks ownership when writing. Logs/events/monitoring reads and routine successful dashboard status polls are excluded to avoid feedback loops and polling noise. The viewer also filters previously recorded successful polling entries without deleting them. Poll failures remain visible. Requests are classified by their actual subsystem, such as PollyDB, Backup, Gateway, Database or Control plane. Customer SDK gateway reads remain logged. The cascade status watcher suspends background/offline polling and polls less frequently when there are no active jobs. Query strings, headers, cookies, request bodies, SQL, raw provider errors and record keys are never captured. Request IDs are also returned in the response header.

Collection is best effort. The queue holds up to 512 requests per gateway process, writes bounded batches and drops entries during queue saturation or database write failure rather than blocking customer operations. It is not a lossless security audit pipeline. Process shutdown may lose queued entries. Existing database-triggered control-plane events are independent of this queue.

The cleanup worker runs each minute and removes request entries across subsystem categories beyond seven days or the newest 10,000 per cluster, at most 5,000 rows per pass. These limits are eventual during bursts. Existing control-plane and job events are not deleted by this cleanup. The viewer currently queries a maximum seven-day window.

This does not collect raw PostgreSQL, RDS, Supabase, authentication-provider, storage-provider or operating-system logs. Those need explicit provider collectors and access configuration. There are no fake sources or generated events standing in for those integrations. Native log drains are not implemented.

## Validation and deployment

`node scripts/cluster-logs-http.cjs` uses disposable local fixtures to check new request arrival, redaction, ownership isolation, filters, histogram counts, and stable history pages including identical event timestamps. `node scripts/log-view-state.cjs` checks filter validation, relative/custom windows, deduplication and microsecond cursor ordering. Go tests verify route redaction, response status/correlation and feedback-loop exclusion.

The backend applies nullable log metadata columns during startup. Deploy the backend and frontend together to enable the feature on AWS. Local changes do not update the running AWS deployment. API log retention and volume should be load-tested before a production durability or retention guarantee is offered.
