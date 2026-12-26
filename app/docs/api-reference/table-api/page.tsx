import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/api-demo";
import { Endpoint } from "@/components/docs/api-endpoint";
import { apiGuides, apiMetadata } from "@/lib/docs/api-reference";
const page = apiGuides["table-api"];
export const metadata = apiMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "target",
          title: "Identify the table",
          body: (
            <>
              <p>
                Use the <Link href="/docs/api-reference/database-discovery">table catalog</Link> to choose a
                target. These requests use the public PostgreSQL table <code>demo_notes</code> with a UUID
                primary key and a text title. Replace the example <code>databaseId</code> throughout. For a
                sharded table, substitute its <code>collectionId</code> and omit <code>databaseId</code>.
              </p>
              <p>
                Each POST below accepts JSON and uses the same bearer key. The advanced routes accept a bare
                table name or a <code>public.</code> prefix. Use letters, digits and underscores, starting
                with a letter or underscore. Names are limited to 63 characters and the{" "}
                <code>pollybase_</code> prefix is reserved.
              </p>
            </>
          ),
        },
        {
          id: "describe",
          title: "Describe columns",
          body: (
            <>
              <Endpoint method="POST" path="/v1/table/describe" />
              <CodeSample
                language="bash"
                label="Shell · POST"
              >{`curl -sS "$POLLYBASE_URL/v1/table/describe" \\
  -H "Authorization: Bearer $POLLYBASE_API_KEY" \\
  -H "Content-Type: application/json" \\
  --data '{
    "table": "demo_notes",
    "databaseId": "11111111-1111-4111-8111-111111111111"
  }'`}</CodeSample>
              <CodeSample language="json" label="200 · Example column from columns[]">{`{
  "name": "id",
  "type": "uuid",
  "nullable": false,
  "primary": true,
  "generated": false,
  "hasDefault": true
}`}</CodeSample>
              <p>
                The response contains the resolved <code>table</code> and an array of <code>columns</code>.
                For this PostgreSQL column, a default can supply a UUID when you omit the ID. A generated
                column is computed by the database. Leave it out of update patches.
              </p>
              <p>
                Check <code>primary</code> before enabling edits. PostgreSQL page reads require a primary
                key, and single-row updates and deletes require a key made of exactly one column.
              </p>
            </>
          ),
        },
        {
          id: "read",
          title: "Select rows",
          body: (
            <>
              <Endpoint method="POST" path="/v1/table/select" />
              <p>
                Request only the title for a compact list. Include the ID as well if the screen needs to
                open an individual note.
              </p>
              <Demo scene="columns" />
              <CodeSample
                language="bash"
                label="Shell · POST"
              >{`curl -sS "$POLLYBASE_URL/v1/table/select" \\
  -H "Authorization: Bearer $POLLYBASE_API_KEY" \\
  -H "Content-Type: application/json" \\
  --data '{
    "table": "demo_notes",
    "databaseId": "11111111-1111-4111-8111-111111111111",
    "columns": [
      "id",
      "title"
    ],
    "limit": 10
  }'`}</CodeSample>
              <CodeSample language="json" label="200 · One matching note">{`{
  "rows": [
    {
      "id": "22222222-2222-4222-8222-222222222222",
      "title": "First draft"
    }
  ],
  "nextCursor": "",
  "route": "source",
  "snapshot": false
}`}</CodeSample>
              <p>
                Read the array in <code>rows</code>. An empty array is a successful read with no matches. A
                nonempty <code>nextCursor</code> means you can request another page. PostgreSQL returns
                bigint and numeric fields as strings here so a JavaScript client can preserve their
                precision.
              </p>
            </>
          ),
        },
        {
          id: "explain",
          title: "Inspect routing",
          body: (
            <>
              <Endpoint method="POST" path="/v1/table/explain" />
              <CodeSample language="json" label="Request body">{`{
  "table": "demo_notes",
  "databaseId": "11111111-1111-4111-8111-111111111111"
}`}</CodeSample>
              <CodeSample language="json" label="200 · Selected PostgreSQL fields">{`{
  "readRoute": "source",
  "snapshot": false,
  "supports": {
    "pagination": true,
    "sorting": true,
    "filters": true,
    "update": true,
    "delete": true,
    "automaticWriteRetry": false
  }
}`}</CodeSample>
              <p>
                This operation describes the route without returning rows. For a collection, look for{" "}
                <code>readRoute</code> set to <code>collection</code>, plus <code>shardKey</code>,{" "}
                <code>state</code> and the <code>globalQuery</code> scan limits. The capabilities describe
                the target. Your key still needs permission for each operation.
              </p>
              <Tip>
                The built-in PollyDB <code>records</code> interface exposes <code>key</code> and{" "}
                <code>document</code>. Use its keyed record routes for changes. For SQL tables, see{" "}
                <Link href="/docs/api-reference/insert-update-delete">single-row writes</Link>.
              </Tip>
            </>
          ),
        },
      ]}
    />
  );
}
