import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";

import { Demo } from "@/components/docs/signal-demo";

import { monitoringGuides, guideMetadata } from "@/lib/docs/monitoring-security";
const page = monitoringGuides["logs-and-alerts"];
export const metadata = guideMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "find",
          title: "Find one request",
          body: (
            <>
              <p>
                Open <strong>Logs & Alerts → Logs</strong> in the affected cluster. Start with the smallest
                time range that includes the incident. If your server recorded{" "}
                <code>X-Pollybase-Request-ID</code>, paste its value into search. The ID connects an
                application response to a matching gateway event.
              </p>
              <p>
                Without an ID, filter by source, method and status. For a failed insert, try{" "}
                <strong>API Gateway</strong>, <code>POST</code> and the status your server received. Select
                a bar in the activity histogram to narrow the interval.
              </p>
              <Demo scene="logs" />
              <p>
                Open the event and compare its method, route, status and duration with the app’s report.
                Save the request ID and timestamp. The route can contain placeholders for private
                identifiers.
              </p>
            </>
          ),
        },
        {
          id: "live",
          title: "Follow a live incident",
          body: (
            <>
              <p>
                Live mode checks for the newest matching events about every three seconds while the tab is
                visible. Scroll down to inspect an earlier entry. New arrivals wait behind{" "}
                <strong>Show newest</strong> so the row you are reading stays in place.
              </p>
              <p>
                Pause updates or select a fixed custom range to investigate a finished incident. A saved
                view remembers filters in this browser for this cluster. JSON export includes loaded rows
                and the time window. The histogram can cover more events than the export.
              </p>
              <Tip>
                Request collection is best effort. A missing event cannot prove that a write failed. For an
                uncertain result, check the stored record and follow the{" "}
                <Link href="/docs/api-reference/error-codes#service">recovery steps</Link>.
              </Tip>
            </>
          ),
        },
        {
          id: "rule",
          title: "Create an alert rule",
          body: (
            <>
              <ol>
                <li>
                  Switch to <strong>Alerts</strong> and choose <strong>Create rule</strong>. Start with one
                  monitored PostgreSQL database while you tune the threshold.
                </li>
                <li>
                  Choose the condition. Availability catches failed probes. Numeric rules cover probe
                  duration, connection count and database size.
                </li>
                <li>
                  Use recent <Link href="/docs/monitoring/metrics">measurements</Link> to choose a
                  threshold. For example, if a probe normally takes 40 ms, investigate how often it exceeds
                  100 ms before using that value.
                </li>
                <li>Save the rule. Check the current state and the time of the reading behind it.</li>
              </ol>
              <Demo scene="alert" />
            </>
          ),
        },
        {
          id: "resolution",
          title: "Read the alert state",
          body: (
            <>
              <p>
                Rules use the monitoring observations. A new or edited rule can evaluate a recent stored
                sample immediately. The live log refresh does not increase the probe frequency.
              </p>
              <p>
                Repeated high readings keep a rule firing. A healthy reading can resolve it. A failed probe
                supplies no new numeric value, so it cannot establish recovery for a latency rule. If a
                firing state becomes stale, check the latest successful observation. Alerts appear in the
                app.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
