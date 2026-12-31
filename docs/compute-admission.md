# Compute request admission

Starter Edge allows five concurrent requests per Developer cluster, seven on Pro and nine on Business or Enterprise across API processes.
The allowance comes from provisioned infrastructure, not a requested plan upgrade.

When all slots are occupied, admission waits up to approximately 1.5 seconds for
a slot, checking cancellation between attempts. No database workload or write
starts during this wait. A sustained overload still returns HTTP 429 with
`Retry-After: 1`. Completed requests release their leases; abandoned leases expire.

A transient 429 is backpressure, not evidence of missing or deleted records.
Applications should retain previously loaded data during a failed refresh and
honor Retry-After for safe read retries. The SDK already retries reads with bounds;
arbitrary writes must not be retried unless protected by idempotency. Repeated 429s
call for inspecting overlapping requests, request duration and provisioned compute.
