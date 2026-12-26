import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/signal-demo";

import { monitoringGuides, guideMetadata } from "@/lib/docs/monitoring-security";
const page = monitoringGuides["query-performance"];
export const metadata = guideMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="timing" />}
      sections={[
        {
          id: "clocks",
          title: "Separate three timings",
          body: (
            <>
              <p>
                A user waits from the moment they click until the result appears. That includes more than
                database work. Choose a single action, such as opening the notes list, and compare three
                measurements.
              </p>
              <ul>
                <li>
                  <strong>Application time</strong> covers whatever your app measures. Record when it starts
                  the request and when the result is usable.
                </li>
                <li>
                  <strong>Gateway duration</strong> in{" "}
                  <Link href="/docs/monitoring/logs-and-alerts">Logs & alerts</Link> measures server
                  handling of the matching request. It can include waiting for capacity, routing and
                  database work.
                </li>
                <li>
                  <strong>Probe latency</strong> in Monitoring measures a separate scheduled query. Use it
                  as context for database health.
                </li>
              </ul>
              <p>
                These clocks can overlap. If the app took 800 ms and the matching gateway request took 520
                ms, about 280 ms remains outside that gateway interval. You need more measurements to locate
                the delay.
              </p>
            </>
          ),
        },
        {
          id: "percentile",
          title: "Understand P95",
          body: (
            <>
              <p>
                Open <strong>Monitoring → Performance</strong>. The 95th percentile is a duration that
                roughly 95% of the successful probe readings fall at or below. In a small set, a single slow
                observation can have a large effect.
              </p>
              <p>
                Compare the same connection and time range, then inspect the individual points. Look at the
                successful probe count as well. A connection with many failed checks can appear fast when
                you consider only the few that succeeded.
              </p>
            </>
          ),
        },
        {
          id: "compare",
          title: "Test one change",
          body: (
            <>
              <p>
                Start with a repeatable read against the same database. This example uses the{" "}
                <Link href="/docs/api-reference/table-api#read">Table API</Link> and a notes table. Replace
                the example ID with your connection ID.
              </p>
              <CodeSample language="json" label="POST /v1/table/select · Small page">{`{
  "databaseId": "11111111-1111-4111-8111-111111111111",
  "table": "demo_notes",
  "columns": ["id", "title"],
  "limit": 20
}`}</CodeSample>
              <p>
                Compare several runs with the original request. First change only the returned columns, then
                try a smaller page. Keep the filter and routing choice fixed. Record the status, number of
                rows and elapsed time for each run.
              </p>
            </>
          ),
        },
        {
          id: "next",
          title: "Read the result",
          body: (
            <>
              <p>
                If the gateway is fast but the page is slow, inspect sequential app calls, transfer time and
                rendering. If the gateway is slow, compare the request with concurrent work and database
                activity. For a sharded sort, check whether the request needs a global scan.
              </p>
              <Tip>
                Keep the request ID alongside your timing. Leave raw SQL, credentials and row contents out
                of reports. Repeated 429 responses are a reason to check{" "}
                <Link href="/docs/monitoring/usage-and-limits">concurrency limits</Link>.
              </Tip>
            </>
          ),
        },
      ]}
    />
  );
}
