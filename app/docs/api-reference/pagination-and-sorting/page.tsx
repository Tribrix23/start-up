import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/api-demo";
import { Endpoint } from "@/components/docs/api-endpoint";
import { apiGuides, apiMetadata } from "@/lib/docs/api-reference";
const page = apiGuides["pagination-and-sorting"];
export const metadata = apiMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "order",
          title: "Set a stable order",
          body: (
            <>
              <Endpoint method="POST" path="/v1/table/select" />
              <p>
                For a list of notes, sort by <code>title</code> and return two rows at a time. Replace the
                sample ID with a PostgreSQL{" "}
                <Link href="/docs/api-reference/database-discovery">database ID</Link>. Use a table with at
                least three notes to see a second page.
              </p>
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
    "order": {
      "column": "title",
      "desc": false
    },
    "limit": 2
  }'`}</CodeSample>
              <p>
                Use one <code>order</code> object. Set <code>desc</code> to true to reverse the main sort.
                PostgreSQL puts nulls last and uses the remaining primary key columns to break ties. With no
                explicit order, it uses the primary key. This keeps two notes with identical titles in a
                predictable sequence.
              </p>
            </>
          ),
        },
        {
          id: "cursor",
          title: "Follow nextCursor",
          body: (
            <>
              <p>
                Use a <code>limit</code> from 1 to 100. The default is 25. Each successful page returns{" "}
                <code>rows</code> and <code>nextCursor</code>. Treat the cursor as an opaque string. Copy it
                into <code>cursor</code> on the next request, keeping the target, filters, selected columns
                and order the same.
              </p>
              <Demo scene="pages" />
              <CodeSample language="json" label="Second request · Replace the cursor placeholder">{`{
  "table": "demo_notes",
  "databaseId": "11111111-1111-4111-8111-111111111111",
  "columns": [
    "id",
    "title"
  ],
  "order": {
    "column": "title",
    "desc": false
  },
  "limit": 2,
  "cursor": "COPY_NEXT_CURSOR_HERE"
}`}</CodeSample>
              <p>
                Stop when <code>nextCursor</code> is empty or absent. A filtered collection page may contain
                fewer rows than requested while there is still more to scan. Use the cursor to decide
                whether to enable Next.
              </p>
            </>
          ),
        },
        {
          id: "loop",
          title: "Read a few pages",
          body: (
            <>
              <p>
                This server-side example prints the page number and row count. It follows at most five pages
                and stops on an error. The next request waits for the previous one to supply its cursor.
              </p>
              <CodeSample
                language="javascript"
                label="JavaScript · Server"
              >{`const base = process.env.POLLYBASE_URL;
const key = process.env.POLLYBASE_API_KEY;
const query = {
  databaseId: "11111111-1111-4111-8111-111111111111",
  table: "demo_notes", columns: ["id", "title"],
  order: { column: "title" }, limit: 2
};
let cursor = "";
for (let page = 1; page <= 5; page++) {
  const response = await fetch(base + "/v1/table/select", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ ...query, cursor }),
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error("HTTP " + response.status);
  const data = await response.json();
  console.log(page, data.rows.length);
  if (!data.nextCursor) break;
  cursor = data.nextCursor;
}`}</CodeSample>
            </>
          ),
        },
        {
          id: "reset",
          title: "Reset a search",
          body: (
            <>
              <p>
                Clear saved cursors when the user changes a filter, switches tables or chooses a different
                order. If a token is rejected with <code>INVALID_CURSOR</code>, restart on page one. For
                Previous, keep the starting cursor of each visited page in a small history for this query.
                For a SQL comparison, <Link href="/docs/resources/postgres-pagination">reproduce a skipped
                row after a deletion</Link> in PostgreSQL.
              </p>
              <Tip>
                <code>snapshot: false</code> means pages can see different database states. A new row or a
                renamed title may shift the page boundary. Deduplicate by primary key for display and
                refresh from the start after edits.
              </Tip>
              <p>
                On a collection, an explicit order can trigger a{" "}
                <Link href="/docs/api-reference/queries-and-filters">global shard scan</Link>. Check the
                table’s scan limits before enabling sorting.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
