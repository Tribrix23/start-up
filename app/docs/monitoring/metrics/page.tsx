import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";

import { Demo } from "@/components/docs/signal-demo";

import { monitoringGuides, guideMetadata } from "@/lib/docs/monitoring-security";
const page = monitoringGuides["metrics"];
export const metadata = guideMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="metrics" />}
      sections={[
        {
          id: "range",
          title: "Start with a time range",
          body: (
            <>
              <p>
                Open <strong>Monitoring → Overview</strong> in the cluster you want to inspect. Choose{" "}
                <strong>Last 24 hours</strong> to get a useful first view. In{" "}
                <strong>Database health</strong>, check the connection name, the latest observation and
                whether the probe succeeded.
              </p>
              <p>
                A probe is a small read-only request that Pollybase sends to a database. The collector
                checks eligible external PostgreSQL connections about once an hour and keeps seven days of
                history. It skips paused clusters, MongoDB connections and built-in PollyDB storage.
              </p>
              <Tip>
                A new connection can have a single dot in <strong>Last hour</strong>. Widen the time range
                or wait for another observation. Refreshing the page reads stored samples without forcing a
                new probe.
              </Tip>
            </>
          ),
        },
        {
          id: "chart",
          title: "Inspect the latency line",
          body: (
            <>
              <ol>
                <li>
                  Choose <strong>Performance</strong>. Find the color for your database and hide other
                  series if their lines overlap.
                </li>
                <li>
                  Hover over a point or use the arrow keys on the chart. Read the timestamp and duration
                  together. The tooltip follows actual observations.
                </li>
                <li>
                  Switch to <strong>Last 7 days</strong> and compare the same time on earlier days. Look for
                  a repeated increase or a single unusual sample.
                </li>
              </ol>
              <p>
                The curve connects observations. A smooth section between two points does not tell you what
                happened minute by minute. A failed or missed probe can break the line. Check{" "}
                <Link href="/docs/monitoring/logs-and-alerts">Logs & alerts</Link> for events near the gap.
              </p>
            </>
          ),
        },
        {
          id: "rates",
          title: "Interpret the counters",
          body: (
            <>
              <p>
                PostgreSQL records running totals. If the commit counter rises from 8,400 to 12,000 in one
                hour, the difference is 3,600 commits. Dividing by 3,600 elapsed seconds gives an average of
                one commit per second.
              </p>
              <p>
                Pollybase skips a pair of samples if a probe failed, the statistics reset, a counter
                decreased, or the gap exceeds 90 minutes. If no valid pair remains, the rate is unavailable.
                The dashboard also marks old readings stale after 90 minutes.
              </p>
              <p>
                These counters include other database activity, including monitoring itself. A transaction
                can contain several queries, and an intentional rollback can be a normal outcome.
              </p>
            </>
          ),
        },
        {
          id: "compare",
          title: "Separate a slow query from a slow connection",
          body: (
            <>
              <p>
                Suppose the database probe stays near 20 ms but a catalog page takes 1.8 seconds.
                Open <Link href="/docs/data-management/sql-editor">the SQL editor</Link> on the same
                connection. Compare a lookup by primary key with the catalog query using the same
                filters and page size as the application.
              </p>
              <p>
                If only the catalog query is slow, check the filter and sort columns against available
                indexes. If both reads are quick, follow a single request through the application logs.
                A page that issues 40 sequential reads at 35 ms each spends about 1.4 seconds waiting
                on reads alone. Check for a query inside a loop before increasing database capacity.
              </p>
            </>
          ),
        },
        {
          id: "investigate",
          title: "Choose the next check",
          body: (
            <>
              <p>
                If one database shows a sustained increase, compare its connections and row activity under{" "}
                <strong>Usage</strong>. If the application slowed down while probes stayed steady, follow a
                real request through{" "}
                <Link href="/docs/monitoring/query-performance">Query performance</Link>. The monitoring
                query and your app’s query can take very different amounts of time.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
