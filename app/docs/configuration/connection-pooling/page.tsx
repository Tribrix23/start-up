import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { Demo } from "@/components/docs/configuration-demo";

import { configurationGuides, guideMetadata } from "@/lib/docs/configuration-tools";
const page = configurationGuides["connection-pooling"];
export const metadata = guideMetadata(page);

export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="pool" />}
      sections={[
        {
          id: "reuse",
          title: "Follow one request",
          body: (
            <>
              <p>
                Open <strong>Cluster Settings → Infrastructure → Disk &amp; pooler</strong>. The{" "}
                <strong>Application-managed</strong> mode means the gateway handles connection reuse. Your
                app sends requests normally.
              </p>
              <p>
                Suppose gateway A finishes a query against <code>db1</code>. It can keep that connection
                open briefly. The next request on A can reuse it without opening a new connection. An idle
                connection still counts toward the limit until it closes.
              </p>
            </>
          ),
        },
        {
          id: "shared",
          title: "Understand the shared limit",
          body: (
            <>
              <p>
                On gateways with shared reservations enabled, each registered PostgreSQL database has a
                budget across those gateways. The gateways coordinate how many connections may open. Each
                gateway keeps its own physical connections.
              </p>
              <ol>
                <li>
                  Set a limit of two. Gateway A opens one connection to <code>db1</code>. Gateway B opens a
                  second.
                </li>
                <li>
                  If B needs another connection while A’s is idle, B cannot borrow A’s socket. It can reuse
                  a local connection when one returns or wait for a reservation to become available.
                </li>
                <li>
                  If the wait exceeds the acquisition timeout or request deadline, the request can fail.
                  Look for repeated waits in{" "}
                  <Link href="/docs/monitoring/logs-and-alerts">Logs &amp; Alerts</Link>.
                </li>
              </ol>
              <Tip>
                The reservation count in the panel adds up connections across the cluster. Two registered
                databases with a limit of two can account for four reservations. Registering the same host
                twice gives each registration a separate budget.
              </Tip>
            </>
          ),
        },
        {
          id: "adjust",
          title: "Change the maximum",
          body: (
            <>
              <p>
                Find <strong>Max pooled connections</strong> and enter a whole number from one through the
                displayed plan limit. Select <strong>Save infrastructure</strong>, then reopen the panel to
                check the effective value. Allow active requests to finish before comparing counts.
              </p>
              <p>
                Keep room on the provider for direct clients and background work. If the panel describes a
                per-gateway maximum, verify shared reservation support across the deployment before relying
                on a combined limit.
              </p>
            </>
          ),
        },
        {
          id: "compare",
          title: "Measure the effect",
          body: (
            <>
              <p>
                Repeat the same short burst and compare elapsed times and failures with your previous run. A
                larger pool only helps when connections are the bottleneck. Check the cluster’s separate{" "}
                <Link href="/docs/configuration/infrastructure#active">active query limits</Link> if
                requests still queue.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
