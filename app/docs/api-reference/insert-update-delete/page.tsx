import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/api-demo";
import { Endpoint } from "@/components/docs/api-endpoint";
import { apiGuides, apiMetadata } from "@/lib/docs/api-reference";
const page = apiGuides["insert-update-delete"];
export const metadata = apiMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "prepare",
          title: "Prepare a test row",
          body: (
            <>
              <p>
                Use a disposable PostgreSQL table named <code>demo_notes</code> with an <code>id</code> UUID
                primary key and a writable <code>title</code>. Replace the database ID with your test
                connection ID. Generate a fresh row UUID and use it in all three requests. The sample IDs
                are illustrative.
              </p>
              <Tip>
                These requests change data. Confirm the target with{" "}
                <Link href="/docs/api-reference/table-api">describe</Link> first. Use{" "}
                <code>gateway:write</code> for the changes and <code>gateway:read</code> to verify them.
              </Tip>
            </>
          ),
        },
        {
          id: "insert",
          title: "Insert one row",
          body: (
            <>
              <Endpoint method="POST" path="/v1/insert" />
              <CodeSample language="bash" label="Shell · POST">{`curl -sS "$POLLYBASE_URL/v1/insert" \\
  -H "Authorization: Bearer $POLLYBASE_API_KEY" \\
  -H "Content-Type: application/json" \\
  --data '{
    "table": "demo_notes",
    "databaseId": "11111111-1111-4111-8111-111111111111",
    "row": {
      "id": "22222222-2222-4222-8222-222222222222",
      "title": "First draft"
    }
  }'`}</CodeSample>
              <CodeSample language="json" label="201 · PostgreSQL">{`{
  "inserted": 1
}`}</CodeSample>
              <p>
                Send a single nonempty <code>row</code>. The PostgreSQL response gives the number inserted.
                Supplying a known UUID makes it possible to look up this exact row if the response is lost.
              </p>
              <Demo scene="write" />
            </>
          ),
        },
        {
          id: "update",
          title: "Update conditionally",
          body: (
            <>
              <Endpoint method="POST" path="/v1/table/update" />
              <p>
                Send the primary key as a string in <code>key</code>. Put only the fields to change in{" "}
                <code>row</code>. The equality filter below protects an edit by checking that the old title
                still matches.
              </p>
              <CodeSample
                language="bash"
                label="Shell · POST"
              >{`curl -sS "$POLLYBASE_URL/v1/table/update" \\
  -H "Authorization: Bearer $POLLYBASE_API_KEY" \\
  -H "Content-Type: application/json" \\
  --data '{
    "table": "demo_notes",
    "databaseId": "11111111-1111-4111-8111-111111111111",
    "key": "22222222-2222-4222-8222-222222222222",
    "filters": [
      {
        "column": "title",
        "op": "eq",
        "value": "First draft"
      }
    ],
    "row": {
      "title": "Ready for review"
    }
  }'`}</CodeSample>
              <CodeSample language="json" label="200 · PostgreSQL">{`{
  "affected": 1,
  "key": "22222222-2222-4222-8222-222222222222"
}`}</CodeSample>
              <p>
                If another editor already changed the title, the condition no longer matches and the gateway
                can return <code>404 NOT_FOUND</code>. Read the latest row and ask the editor to reconcile
                it. Leave primary keys, generated fields and read options out of the patch.
              </p>
            </>
          ),
        },
        {
          id: "delete",
          title: "Delete the test row",
          body: (
            <>
              <Endpoint method="POST" path="/v1/table/delete" />
              <p>
                Delete only the row you just edited. Keep the title check so a later edit prevents this
                cleanup. The key is required even when you include filters.
              </p>
              <CodeSample
                language="bash"
                label="Shell · POST"
              >{`curl -sS "$POLLYBASE_URL/v1/table/delete" \\
  -H "Authorization: Bearer $POLLYBASE_API_KEY" \\
  -H "Content-Type: application/json" \\
  --data '{
    "table": "demo_notes",
    "databaseId": "11111111-1111-4111-8111-111111111111",
    "key": "22222222-2222-4222-8222-222222222222",
    "filters": [
      {
        "column": "title",
        "op": "eq",
        "value": "Ready for review"
      }
    ]
  }'`}</CodeSample>
              <p>
                Look for <code>affected</code> equal to 1 and the same <code>key</code>. A select filtered
                by that ID should now return an empty array. If a write times out or returns{" "}
                <code>COMMIT_UNKNOWN</code>, check the row before deciding whether another write is
                necessary.
              </p>
            </>
          ),
        },
        {
          id: "sharded",
          title: "Write to a collection",
          body: (
            <>
              <p>
                For a sharded table, use <code>collectionId</code> instead of <code>databaseId</code>.
                Include the primary and partition values on insert. For related child rows, the parent
                reference determines placement.
              </p>
              <ol>
                <li>
                  Before updating or deleting, read{" "}
                  <code>
                    GET /v1/collections/{"{id}"}/records/{"{key}"}
                  </code>
                  . Take the record’s current <code>version</code>.
                </li>
                <li>
                  Send the version in a quoted <code>If-Match</code> header and choose a fresh{" "}
                  <code>Idempotency-Key</code> for this logical change. Reuse that token only for the same
                  operation.
                </li>
                <li>
                  Use the update or delete path above with the collection target and record key. If the
                  version changed, fetch the latest record before making a new decision.
                </li>
              </ol>
              <CodeSample language="http" label="Example headers · Version 7">{`If-Match: "7"
Idempotency-Key: 8e962dc2-345a-4d81-a540-e5511c788cb2`}</CodeSample>
              <p>
                Ordinary PostgreSQL updates use filters for preconditions and reject <code>If-Match</code>.
                {" "}For PostgreSQL inserts, updates and deletes, send a unique <code>Idempotency-Key</code>
                {" "}of 8–128 visible ASCII characters. Retry with the same target, key and request.
                If you see <code>COMMIT_UNKNOWN</code> or <code>WRITE_ROUTE_CHANGED</code>, check the
                original write before issuing another one. A new key can cause a duplicate.
              </p>
              <p>
                For the built-in PollyDB <code>records</code> table, use PUT or DELETE on the{" "}
                <Link href="/docs/api-reference/cluster-endpoints">keyed database route</Link>.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
