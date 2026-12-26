import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/operations-demo";

import { dataGuides, operationsMetadata } from "@/lib/docs/operations";
const page = dataGuides["sql-editor"];
export const metadata = operationsMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "first",
          title: "Run a small SELECT",
          body: (
            <>
              <p>
                Open <strong>Data Workspace → SQL</strong>. Check <strong>Run query on</strong> and choose
                the PostgreSQL connection that holds your{" "}
                <Link href="/docs/data-management/table-editor">notes table</Link>. The SQL editor keeps its
                own target selection, so confirm it even if you just viewed the table in Explorer.
              </p>
              <CodeSample language="sql" label="SQL · Inspect five notes">{`SELECT id, title
FROM public.demo_notes
ORDER BY id
LIMIT 5;`}</CodeSample>
              <p>
                Choose <strong>Run query</strong>. You should see the ID and title columns with at most five
                rows. An empty result can mean the table exists but has no notes. An unknown relation error
                calls for a check of the selected database, schema and spelling.
              </p>
            </>
          ),
        },
        {
          id: "targets",
          title: "Compare results",
          body: (
            <>
              <p>
                Select a second database only if it has the same table and you intend to query both. Run the
                same SELECT and compare each result separately. The editor uses a default of 100 rows for a
                SELECT and caps results at 500 per database.
              </p>
              <p>
                Use an explicit <code>ORDER BY</code> when comparing samples. A row missing from the first
                five may simply have a different position. To check one note, use its full ID in a
                condition.
              </p>
              <CodeSample language="sql" label="SQL · Replace the sample UUID">{`SELECT id, title
FROM public.demo_notes
WHERE id = '22222222-2222-4222-8222-222222222222';`}</CodeSample>
            </>
          ),
        },
        {
          id: "scripts",
          title: "Run a script",
          body: (
            <>
              <p>
                When a script contains several statements, use the statement picker to run one. For{" "}
                <strong>Run all</strong>, select exactly one supported PostgreSQL or PollyDB target. Review
                the statements in order and type <code>RUN ALL</code> only when you intend to execute the
                whole script.
              </p>
              <Demo scene="script" />
              <p>
                The editor accepts up to 50 statements. It checks supported write syntax before starting.
                Permissions, dependencies and missing objects can still cause failures during execution.
                Each successful statement commits separately.
              </p>
            </>
          ),
        },
        {
          id: "retry",
          title: "Recover after a failure",
          body: (
            <>
              <p>
                Suppose a script creates a table, inserts two notes and then fails to create an index.
                Review the statement statuses and read the table before retrying. Running the entire script
                again could insert duplicates. Correct the failed statement and continue from there.
              </p>
              <Tip>
                The dashboard supports a defined set of SQL operations. A SELECT runs directly, while
                changes require confirmation. For policy-managed tables, use supported{" "}
                <Link href="/docs/data-management/data-workspace">Explorer actions</Link> or the{" "}
                <Link href="/docs/api-reference/insert-update-delete">gateway write routes</Link>.
              </Tip>
            </>
          ),
        },
      ]}
    />
  );
}
