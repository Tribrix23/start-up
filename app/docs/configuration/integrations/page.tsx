import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { Demo } from "@/components/docs/configuration-demo";

import { configurationGuides, guideMetadata } from "@/lib/docs/configuration-tools";
const page = configurationGuides["integrations"];
export const metadata = guideMetadata(page);

export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="integration" />}
      sections={[
        {
          id: "status",
          title: "Check delivery status",
          body: (
            <>
              <p>
                Open <strong>Cluster Settings → Integrations → Available adapters</strong>. Each card
                describes a possible destination. In the current dashboard, <strong>Configure</strong> opens
                a preview explaining that a separate integration backend is required.
              </p>
              <p>
                If the card says <strong>Not configured</strong>, no destination has been connected. Opening
                the preview does not register a webhook, change a key or send a test event. Keep checking
                your incidents in <Link href="/docs/monitoring/logs-and-alerts">Logs &amp; Alerts</Link>.
              </p>
            </>
          ),
        },
        {
          id: "destinations",
          title: "Choose a destination",
          body: (
            <>
              <p>
                Decide who needs the information and what they should do with it. The previews cover four
                different uses.
              </p>
              <ul>
                <li>
                  <strong>Slack Alerts</strong> describes a team channel for threshold or failover updates.
                  Use a channel people actually monitor.
                </li>
                <li>
                  <strong>PagerDuty</strong> describes an on-call destination for incidents that require
                  immediate intervention.
                </li>
                <li>
                  <strong>Datadog Telemetry</strong> describes a stream of metrics and latency distributions
                  for investigating performance over time.
                </li>
                <li>
                  <strong>Custom Webhook</strong> describes signed lifecycle notifications for a receiver
                  your team runs.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "walkthrough",
          title: "Trace an incident today",
          body: (
            <>
              <ol>
                <li>
                  Open <strong>Logs &amp; Alerts → Alerts</strong>. Pick a firing rule and note the
                  database, threshold and observation time.
                </li>
                <li>
                  Open <Link href="/docs/monitoring/metrics">Metrics</Link> for the same time range. Compare
                  the latest reading with a normal period.
                </li>
                <li>
                  Check the log stream for related errors. Share the time, affected service and request ID
                  with the responsible team through your existing incident channel.
                </li>
                <li>
                  Watch the rule for recovery. Record when a healthy sample arrives and confirm the
                  application also recovered.
                </li>
              </ol>
            </>
          ),
        },
        {
          id: "verify",
          title: "Plan a delivery check",
          body: (
            <>
              <p>
                When evaluating a separate delivery service, use a test destination first. Confirm that one
                incident reaches the expected team, repeated observations stay grouped and recovery is
                recognizable. Keep the receiver’s delivery record alongside the source event.
              </p>
              <Tip>
                A firing rule proves that Pollybase detected a condition. Confirm receipt independently
                before relying on any external channel for on-call coverage.
              </Tip>
            </>
          ),
        },
      ]}
    />
  );
}
