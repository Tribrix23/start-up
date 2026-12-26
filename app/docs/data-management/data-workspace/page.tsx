import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";

import { Demo } from "@/components/docs/operations-demo";

import { dataGuides, operationsMetadata } from "@/lib/docs/operations";
const page = dataGuides["data-workspace"];
export const metadata = operationsMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="workspace" />}
      sections={[
        {
          id: "scope",
          title: "Choose your databases",
          body: (
            <>
              <p>
                Open <strong>Data Workspace → Explorer</strong> in the cluster you want to inspect. Start
                with one database. In a cluster with a test connection and a production connection, both may
                have a table called <code>demo_notes</code>. Selecting only the test connection makes the
                first check easier.
              </p>
              <ol>
                <li>
                  Open the database picker above the workspace. Select the connection you recognize from{" "}
                  <strong>Databases</strong>.
                </li>
                <li>
                  Choose a schema in the left pane. Most examples in these guides use <code>public</code>.
                </li>
                <li>
                  Type <code>notes</code> in <strong>Filter tables</strong>. Select the table name to load
                  it. Typing in this box leaves the current table open until you choose another one.
                </li>
              </ol>
              <p>
                Explorer remembers your table and schema in this browser for each cluster. Check the
                selection when returning to a workspace after someone changes its connections.
              </p>
            </>
          ),
        },
        {
          id: "rows",
          title: "Read a combined grid",
          body: (
            <>
              <p>
                Add a second connection to compare tables. Explorer can show rows from compatible tables
                together. The <strong>Database</strong> column identifies the source of each row. Look at
                the primary key and the source together before editing a value.
              </p>
              <p>
                Imagine two rows with the same title. They might be independent notes with different IDs, or
                physical copies of the same logical record. Check the policy for the table before counting
                either as a duplicate.
              </p>
              <Tip>
                The footer counts rows on this page. An unsorted view shows up to 25 rows per database. A
                sorted view shows 25 per page across the selection. Use the table’s policy to check logical
                record counts.
              </Tip>
            </>
          ),
        },
        {
          id: "tools",
          title: "Pick the right view",
          body: (
            <>
              <ul>
                <li>
                  <strong>Explorer</strong> lets you filter the visible data, inspect a value and make a
                  targeted edit. Follow the{" "}
                  <Link href="/docs/data-management/table-editor">Table Editor walkthrough</Link> to add
                  your first row.
                </li>
                <li>
                  <strong>SQL</strong> lets you ask a precise question, such as which titles match a
                  pattern. Check the SQL targets separately before running the statement.
                </li>
                <li>
                  <strong>Schema</strong> shows table structures and relationships. Use it to find the
                  column that connects an item to a category.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "empty",
          title: "Investigate missing data",
          body: (
            <>
              <p>
                Clear the row filters and return to the first page. Check that the expected database is
                selected, then refresh. If a connection reports an error, the available rows can give an
                incomplete picture. Retry that connection before drawing conclusions about missing records.
              </p>
              <p>
                An empty schema is a valid result. If the schema itself is missing, check its name and the
                connection role’s permissions in{" "}
                <Link href="/docs/data-management/schema-management">Schema management</Link>.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
