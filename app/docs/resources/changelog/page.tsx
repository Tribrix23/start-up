import Link from "next/link";
import { GuidePage } from "@/components/docs/getting-started";
import { Demo } from "@/components/docs/resource-demo";

import { resources, guideMetadata } from "@/lib/docs/resources";
const page = resources["changelog"];
export const metadata = guideMetadata(page);

export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "pooling",
          title: "December 26, 2026",
          body: (
            <>
              <p>
                <strong>Shared provider connection limits.</strong> Gateways sharing a metadata database can
                coordinate reservations for each registered PostgreSQL database. Adding a gateway no longer
                multiplies the plan limit when all gateways participate. Each process still owns its
                physical connections.
              </p>
              <Demo scene="budget" />
              <p>
                After updating all gateways, open{" "}
                <Link href="/docs/configuration/connection-pooling">Connection pooling</Link>. Check the
                shared reservation count and allow for idle connections that have yet to close. Separately
                registered connections to the same host have independent budgets.
              </p>
              <p>
                <strong>Request concurrency.</strong> Cluster compute limits cover active work across API
                processes. Brief bursts can wait for a slot. Starter Edge admits five to nine active requests per cluster depending on the plan and can
                return HTTP 429 when the wait expires. Check the{" "}
                <Link href="/docs/monitoring/usage-and-limits">usage guide</Link> before changing the pool
                size.
              </p>
              <p>
                <strong>Related tables.</strong> The sharding workflow supports a recoverable gateway
                coordinator for eligible related tables. Use the gateway for consistent reads during moves.
                Direct SQL can see intermediate changes. Check the selected family in{" "}
                <Link href="/docs/scaling-and-reliability/sharding">Sharding</Link>.
              </p>
            </>
          ),
        },
        {
          id: "december-24",
          title: "December 24, 2026",
          body: (
            <>
              <p>
                <strong>Cluster logs.</strong> The live log viewer combines cluster events with
                authenticated API request logs. New entries can accumulate while you inspect older activity.
                Choose <strong>Show newest</strong> to return to recent events. See{" "}
                <Link href="/docs/monitoring/logs-and-alerts">Logs &amp; alerts</Link> for filters and
                request IDs.
              </p>
              <p>
                <strong>PostgreSQL replication.</strong> Compatible external PostgreSQL connections can use
                native logical replication. The source publishes changes and a subscription applies them on
                the destination. Policies involving PollyDB use a separate snapshot workflow. Check the mode
                and latest successful refresh before comparing data.
              </p>
            </>
          ),
        },
        {
          id: "sdk",
          title: "JavaScript SDK 0.4.0",
          body: (
            <>
              <p>
                The supplied <code>@pollybase/sdk</code> package requires a matching gateway. Its table
                client supports column sorting, range filters and pattern matching on compatible PostgreSQL
                and ready typed sharded tables.
              </p>
              <ol>
                <li>
                  Update the gateway first. Confirm that discovery and a simple read succeed in staging.
                </li>
                <li>
                  Update the client using the <Link href="/docs/sdks/installation">installation guide</Link>
                  . Check the installed package version and use Node.js 20.3 or newer.
                </li>
                <li>
                  Run the <Link href="/docs/resources/examples">two-page read example</Link>. Test any
                  sharded queries against representative data because global queries have scan and time
                  limits.
                </li>
              </ol>
            </>
          ),
        },
      ]}
    />
  );
}
