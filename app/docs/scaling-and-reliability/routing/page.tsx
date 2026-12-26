import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/operations-demo";

import { scalingGuides, operationsMetadata } from "@/lib/docs/operations";
const page = scalingGuides["routing"];
export const metadata = operationsMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="routing" />}
      sections={[
        {
          id: "request",
          title: "Address the source",
          body: (
            <>
              <p>
                Consider a notes app with a primary database and a reporting replica. The app sends a
                supported single-table SELECT to the gateway using the <strong>source database ID</strong>.
                With automatic routing, the gateway can choose a healthy replica for the table.
              </p>
              <p>
                Find the source in{" "}
                <Link href="/docs/api-reference/database-discovery">Database discovery</Link>. Replace the
                sample ID below and send the JSON body to <code>POST /v1/query</code> from your server with{" "}
                <code>gateway:read</code> access.
              </p>
              <CodeSample language="json" label="Gateway SQL · List notes">{`{
  "databaseId": "11111111-1111-4111-8111-111111111111",
  "sql": "SELECT id, title FROM public.demo_notes LIMIT 10",
  "consistency": "auto"
}`}</CodeSample>
              <p>
                Check the <code>X-Pollybase-Route</code> response header when present. A value of{" "}
                <code>replica</code> means a replica served that request. One response does not establish
                where the next request will run.
              </p>
            </>
          ),
        },
        {
          id: "fresh",
          title: "Read after a write",
          body: (
            <>
              <p>
                After someone changes a title, send the same query with <code>consistency</code> set to{" "}
                <code>strong</code>. This keeps the request on the source. Otherwise a healthy asynchronous
                replica can briefly return the previous title.
              </p>
              <Tip>
                These routing rules apply to gateway SQL. Advanced <code>/v1/table/select</code> reports its
                own route. Use <Link href="/docs/api-reference/table-api#explain">table explain</Link> to
                inspect a table’s source or collection route.
              </Tip>
            </>
          ),
        },
        {
          id: "eligible",
          title: "Check replica eligibility",
          body: (
            <>
              <p>
                Open <strong>Policies → Routing</strong>. Automatic routing can work without a saved
                override when a suitable native replica is streaming. The gateway considers recent health,
                lag, response time and load. Joins stay on the source. A periodic PollyDB snapshot does not
                provide a native streaming subscription.
              </p>
              <p>
                If reads stay on the source, check the table under{" "}
                <Link href="/docs/scaling-and-reliability/replication">Replication</Link>. Look for an
                incomplete initial copy, a paused destination, stale health information or a large backlog.
              </p>
            </>
          ),
        },
        {
          id: "override",
          title: "Customize routing",
          body: (
            <>
              <p>
                Use <strong>Topology</strong> to configure a routing override for the source.{" "}
                <strong>Primary only</strong> keeps reads on the source.{" "}
                <strong>Prefer target for reads</strong> favors eligible targets according to the read
                weight. <strong>Round robin</strong> alternates turns between the source and eligible
                replicas.
              </p>
              <p>
                Save one clear override per source. Conflicting overrides can leave reads on the source.
                After saving, send a few representative SELECT requests and inspect their routes. Writes
                continue to use the writer.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
