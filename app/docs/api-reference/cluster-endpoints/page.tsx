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
          title: "Use one cluster URL",
          body: (
            <>
              <p>Send JSON directly to the copied cluster URL using POST. Supply your cluster key as a Bearer token. The server checks every operation against that key before executing a transaction.</p>
              <ul>
                <li>Use <code>gateway:read</code> for SELECT and catalog requests such as <code>{'{"action":"databases"}'}</code>.</li>
                <li>Use <code>gateway:write</code> for INSERT, UPDATE and DELETE. A transaction with SELECT and UPDATE needs both scopes.</li>
                <li>CREATE INDEX, GRANT and REVOKE require <code>cluster:orchestrate</code> on a production key. Role grants apply only to customer-managed PostgreSQL tables.</li>
              </ul>
              <CodeSample language="json" label="POST · Update one row">{`{
  "action": "update",
  "databaseId": "11111111-1111-4111-8111-111111111111",
  "table": "demo_notes",
  "key": "42",
  "row": { "title": "Reviewed" }
}`}</CodeSample>
              <p>Use <code>action</code> for structured table requests with select, insert, update, delete, describe or explain. For built-in PollyDB records use getRecord, putRecord or deleteRecord with databaseId and key. Include a document for putRecord.</p>
              <CodeSample language="json" label="POST · Preview and roll back">{`{
  "databaseId": "11111111-1111-4111-8111-111111111111",
  "statements": ["BEGIN", "UPDATE demo_notes SET title = 'Reviewed' WHERE id = 42", "SELECT title FROM demo_notes WHERE id = 42", "ROLLBACK"]
}`}</CodeSample>
              <p>Send the entire transaction in one request. Use COMMIT to persist it. SQL writes require an independent database and existing public tables. Use the <Link href="/docs/api-reference/table-api">Table API</Link> for policy-managed rows. Existing versioned routes remain available for compatibility.</p>
            </>
          ),
        },
        {
          id: "sql",
          title: "Send a SQL read",
          body: (
            <>
              <Endpoint method="POST" path="/" />
              <p>
                This example assumes a PostgreSQL database with a <code>demo_notes</code> table. Replace the
                sample database ID. The gateway accepts a restricted SELECT syntax up to 16,384 bytes. Use a
                fixed query and keep user input in structured filters.
              </p>
              <CodeSample language="bash" label="Shell · POST">{`curl -sS "$POLLYBASE_URL" \\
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
                Use the same cluster URL in curl and the JavaScript SDK. Keep your key on the server.
              </Tip>
            </>
          ),
        },
      ]}
    />
  );
}
