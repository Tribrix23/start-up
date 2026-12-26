import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/api-demo";
import { Endpoint } from "@/components/docs/api-endpoint";
import { apiGuides, apiMetadata } from "@/lib/docs/api-reference";
const page = apiGuides["cluster-endpoints"];
export const metadata = apiMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "base",
          title: "Find the base URL",
          body: (
            <>
              <p>
                Open your cluster and choose <strong>Connect</strong>. Copy the full endpoint into{" "}
                <code>POLLYBASE_URL</code> and load a{" "}
                <Link href="/docs/api-reference/authentication">read key</Link> into{" "}
                <code>POLLYBASE_API_KEY</code>. The examples use a base URL without a trailing slash.
              </p>
              <p>
                Keep any path in the copied URL. For example, if it ends in <code>/api/gateway/pb-…</code>,
                replacing that part with <code>/v1/tables</code> would lose the cluster reference. A custom
                gateway host may have a shorter base.
              </p>
              <Demo scene="url" />
            </>
          ),
        },
        {
          id: "root",
          title: "Check capabilities",
          body: (
            <>
              <Endpoint method="GET" path="/" />
              <CodeSample language="bash" label="Shell · GET">{`curl -sS "$POLLYBASE_URL" \\
  -H "Authorization: Bearer $POLLYBASE_API_KEY"`}</CodeSample>
              <CodeSample language="json" label="200 · Selected fields">{`{
  "version": "v1",
  "capabilities": [
    "table-pagination",
    "table-filtering",
    "table-mutations",
    "schema-description",
    "routing-inspection"
  ]
}`}</CodeSample>
              <p>
                The root also identifies the cluster and advertises common endpoint paths. Use capabilities
                to decide which controls to offer. A cluster can support mutations while the current key
                only permits reads.
              </p>
            </>
          ),
        },
        {
          id: "route",
          title: "Choose a route",
          body: (
            <>
              <ul>
                <li>
                  <strong>Catalog.</strong> Start with <code>GET /v1/databases</code>,{" "}
                  <code>GET /v1/tables</code> or <code>GET /v1/collections</code> to find the relevant IDs.
                </li>
                <li>
                  <strong>Rows.</strong> Use the <Link href="/docs/api-reference/table-api">Table API</Link>{" "}
                  for projections, filters and cursors. The basic <code>POST /v1/select</code> route takes a
                  simpler request. New paged screens should use <code>POST /v1/table/select</code>.
                </li>
                <li>
                  <strong>Records.</strong> Read one key at{" "}
                  <code>
                    GET /v1/databases/{"{id}"}/records/{"{key}"}
                  </code>{" "}
                  for PollyDB or{" "}
                  <code>
                    GET /v1/collections/{"{id}"}/records/{"{key}"}
                  </code>{" "}
                  for a sharded collection. Replace both placeholders with actual values.
                </li>
                <li>
                  <strong>SQL.</strong> Use <code>POST /v1/query</code> for a supported read-only SELECT
                  against a specific database.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "sql",
          title: "Send a SQL read",
          body: (
            <>
              <Endpoint method="POST" path="/v1/query" />
              <p>
                This example assumes a PostgreSQL database with a <code>demo_notes</code> table. Replace the
                sample database ID. The gateway accepts a restricted SELECT syntax up to 32,768 bytes. Use a
                fixed query and keep user input in structured filters.
              </p>
              <CodeSample language="bash" label="Shell · POST">{`curl -sS "$POLLYBASE_URL/v1/query" \\
  -H "Authorization: Bearer $POLLYBASE_API_KEY" \\
  -H "Content-Type: application/json" \\
  --data '{
    "databaseId": "11111111-1111-4111-8111-111111111111",
    "sql": "SELECT id, title FROM demo_notes LIMIT 5",
    "consistency": "strong"
  }'`}</CodeSample>
              <p>
                With <code>auto</code>, an eligible replica can serve the read. Use <code>strong</code> to
                read the source directly when you need to check a recent change.
              </p>
              <Tip>
                Pass just the base URL to the JavaScript SDK. It adds the version and route for you. In
                curl, append each path exactly as shown.
              </Tip>
            </>
          ),
        },
      ]}
    />
  );
}
