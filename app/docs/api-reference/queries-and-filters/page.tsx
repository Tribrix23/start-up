import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/api-demo";
import { Endpoint } from "@/components/docs/api-endpoint";
import { apiGuides, apiMetadata } from "@/lib/docs/api-reference";
const page = apiGuides["queries-and-filters"];
export const metadata = apiMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="filter" />}
      sections={[
        {
          id: "request",
          title: "Build a filter",
          body: (
            <>
              <Endpoint method="POST" path="/v1/table/select" />
              <p>
                Suppose your notes contain “First draft”, “Final draft” and “Ideas”. To find titles
                containing “draft” but exclude the final copy, send two conditions. Every condition must
                match the same row.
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
      "title"
    ],
    "filters": [
      {
        "column": "title",
        "op": "ilike",
        "value": "%draft%"
      },
      {
        "column": "title",
        "op": "ne",
        "value": "Final draft"
      }
    ]
  }'`}</CodeSample>
              <CodeSample language="json" label="200 · Matching rows">{`{
  "rows": [
    {
      "title": "First draft"
    }
  ],
  "nextCursor": "",
  "route": "source",
  "snapshot": false
}`}</CodeSample>
              <p>
                Use <code>column</code> for the exact name returned by{" "}
                <Link href="/docs/api-reference/table-api">describe</Link>, <code>op</code> for the
                comparison, and <code>value</code> for a scalar such as a string, number or boolean. Keep{" "}
                <code>filters</code> separate from <code>columns</code>. You can test a field without
                returning it.
              </p>
            </>
          ),
        },
        {
          id: "operators",
          title: "Choose an operator",
          body: (
            <>
              <ul>
                <li>
                  <strong>Exact values.</strong> Use <code>eq</code> for equal and <code>ne</code> for
                  unequal. Use equality when the user entered a literal title containing percent signs.
                </li>
                <li>
                  <strong>Ranges.</strong> Use <code>gt</code> and <code>lt</code> to exclude the boundary,
                  or <code>gte</code> and <code>lte</code> to include it. For a price from 10 up to 20,
                  combine <code>gte</code> 10 with <code>lt</code> 20.
                </li>
                <li>
                  <strong>Patterns.</strong> On PostgreSQL, <code>like</code> respects case and{" "}
                  <code>ilike</code> ignores case. A percent sign matches any sequence of characters. An
                  underscore matches one character.
                </li>
                <li>
                  <strong>Missing values.</strong> Use <code>isNull</code> or <code>notNull</code> without a
                  value. An empty string still counts as a value.
                </li>
              </ul>
              <CodeSample language="json" label="Example · One filter for an untitled note">{`{
  "column": "title",
  "op": "isNull"
}`}</CodeSample>
            </>
          ),
        },
        {
          id: "limits",
          title: "Keep the query small",
          body: (
            <>
              <p>
                Choose up to 100 distinct columns and at most 16 filters. Omitting <code>columns</code>{" "}
                selects all available fields, so provide a shorter list for wide tables. Unknown columns,
                repeated selections, and operators outside the list can produce{" "}
                <code>400 INVALID_QUERY</code>.
              </p>
              <Tip>
                To search as someone types, wait for a short pause, cancel superseded requests and clear the
                old cursor whenever the search changes.
              </Tip>
            </>
          ),
        },
        {
          id: "shards",
          title: "Search across shards",
          body: (
            <>
              <p>
                For a collection, equality filters with no explicit order can use the collection query path.
                Use each equality column once. An explicit sort or a different comparison sends the select
                through the global query path.
              </p>
              <Demo scene="scan" />
              <p>
                A global query needs a ready typed table and temporary table support. The gateway can scan
                up to 10,000 rows or 16 MiB, whichever comes first. A small <code>limit</code> controls how
                many rows come back, while sorting may still require inspecting every candidate.
              </p>
              <p>
                For <code>413 QUERY_BUDGET_EXCEEDED</code>, use a record key when you know it, or switch to
                an unordered equality query if that answers the question. Check the limits on{" "}
                <code>/v1/table/explain</code> before offering arbitrary sorts.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
