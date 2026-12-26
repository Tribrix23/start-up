import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/api-demo";
import { Endpoint } from "@/components/docs/api-endpoint";
import { apiGuides, apiMetadata } from "@/lib/docs/api-reference";
const page = apiGuides["database-discovery"];
export const metadata = apiMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="targets" />}
      sections={[
        {
          id: "connections",
          title: "List connections",
          body: (
            <>
              <Endpoint method="GET" path="/v1/databases" />
              <p>
                Start with the cluster’s <Link href="/docs/api-reference/cluster-endpoints">base URL</Link>{" "}
                and a key with read access. The response lists connections by ID, display name and adapter.
                Use the display name in your picker and keep the ID as its value.
              </p>
              <CodeSample language="bash" label="Shell · GET">{`curl -sS "$POLLYBASE_URL/v1/databases" \\
  -H "Authorization: Bearer $POLLYBASE_API_KEY"`}</CodeSample>
              <CodeSample language="json" label="200 · Example connections">{`{
  "databases": [
    {
      "id": "11111111-1111-4111-8111-111111111111",
      "name": "notes-dev",
      "adapter": "postgres"
    }
  ]
}`}</CodeSample>
              <p>
                The adapter describes how the gateway talks to a database. A connection in this list may
                have no accessible public tables. Load the table catalog before letting a user select a row
                source.
              </p>
            </>
          ),
        },
        {
          id: "tables",
          title: "List logical tables",
          body: (
            <>
              <Endpoint method="GET" path="/v1/tables" />
              <CodeSample language="bash" label="Shell · GET">{`curl -sS "$POLLYBASE_URL/v1/tables" \\
  -H "Authorization: Bearer $POLLYBASE_API_KEY"`}</CodeSample>
              <CodeSample language="json" label="200 · Example catalog">{`{
  "tables": [
    {
      "name": "demo_notes",
      "kind": "postgres",
      "databaseId": "11111111-1111-4111-8111-111111111111"
    },
    {
      "name": "items",
      "kind": "collection",
      "collectionId": "44444444-4444-4444-8444-444444444444",
      "key": "id",
      "partitionKey": "category_id"
    }
  ]
}`}</CodeSample>
              <p>
                The table name appears as <code>name</code> in a catalog entry. When making a request, copy
                it into <code>table</code>. Keep the matching ID alongside it.
              </p>
              <ul>
                <li>
                  <strong>postgres</strong> identifies a public SQL table. Pass its <code>databaseId</code>.
                </li>
                <li>
                  <strong>pollydb</strong> identifies the built-in <code>records</code> interface. Use its{" "}
                  <code>databaseId</code> and the record key.
                </li>
                <li>
                  <strong>collection</strong> identifies a logical table distributed across shards. Pass its{" "}
                  <code>collectionId</code>. The gateway resolves the physical owners.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "pin",
          title: "Resolve duplicate names",
          body: (
            <>
              <p>
                Suppose both your test and reporting databases contain <code>demo_notes</code>. A name alone
                could refer to either. The advanced table routes return <code>409 AMBIGUOUS_TABLE</code>{" "}
                until you choose one.
              </p>
              <CodeSample language="json" label="Request body · Choose notes-dev">{`{
  "table": "demo_notes",
  "databaseId": "11111111-1111-4111-8111-111111111111"
}`}</CodeSample>
              <p>
                Use exactly one target ID. Confirm its columns with{" "}
                <Link href="/docs/api-reference/table-api">describe</Link> before the first write. If your
                app is configured for a single database, pin that ID even while the table name is unique.
              </p>
            </>
          ),
        },
        {
          id: "changes",
          title: "Handle catalog changes",
          body: (
            <>
              <Endpoint method="GET" path="/v1/collections" />
              <p>
                After deploying a sharding policy, refresh the catalog and check the collection list.
                Rebuild your selection from the current table kind and ID. Old physical database IDs may no
                longer identify the logical table.
              </p>
              <Tip>
                If discovery returns <code>503 DISCOVERY_UNAVAILABLE</code>, the gateway could not finish
                checking every candidate. Retry a read with a known target ID. Keep the last successful
                selection until you can confirm a change.
              </Tip>
            </>
          ),
        },
      ]}
    />
  );
}
