import Link from "next/link";
import GettingStarted, { Tip } from "@/components/docs/getting-started";
import { guideMetadata, guides } from "@/lib/docs/getting-started";

export const metadata = guideMetadata("explore");

export default function Page() {
  return (
    <GettingStarted
      guide="explore"
      sections={[
        {
          id: "choose-database",
          title: "Select a database",
          body: (
            <>
              <p>
                Open <strong>Data Workspace → Explorer</strong> in your cluster. Select just the{" "}
                <code>notes</code> connection in the database picker and choose the <code>public</code>{" "}
                schema. If you don’t see your connection,{" "}
                <Link href={guides.database.href}>check the database setup</Link>.
              </p>
              <Tip>
                Use a test database for the example. To browse existing records without changing anything,
                select a table in the left panel and try the row filter.
              </Tip>
            </>
          ),
        },
        {
          id: "create-table",
          title: "Create a notes table",
          body: (
            <>
              <p>
                Each row will hold one note. Give it an ID so you can identify it even when two notes
                have the same title.
              </p>
              <ol>
                <li>
                  Select <strong>New table</strong> beside the schema picker. Under{" "}
                  <strong>Apply to</strong>, confirm the destination and name the table{" "}
                  <code>demo_notes</code>.
                </li>
                <li>
                  Keep the default <code>id</code> column with <strong>Generate UUID</strong> enabled. This
                  gives each note a unique ID automatically.
                </li>
                <li>
                  Select <strong>Add column</strong>, name it <code>title</code>, and set its type to{" "}
                  <code>text</code>. Select <strong>Create table</strong>.
                </li>
              </ol>
              <p>
                Look for <code>demo_notes</code> in the <code>public</code> schema. The table should have
                two columns and no rows.
              </p>
            </>
          ),
        },
        {
          id: "first-row",
          title: "Save your first note",
          body: (
            <>
              <p>
                Open <code>demo_notes</code> and select <strong>Insert → Insert row</strong>. Check the
                destination, leave <code>id</code> untouched, and enter <code>My first note</code> in the{" "}
                <code>title</code> field. Select <strong>Insert row</strong> to save it.
              </p>
              <p>
                Refresh Explorer. You should see one row with a generated ID and the title{" "}
                <strong>My first note</strong>. Try typing <code>first</code> in the row filter to find it
                again.
              </p>
              <p>
                You can keep adding notes to this table. If you connect a second database later, open{" "}
                <strong>Topology</strong> to see both connections in the same cluster.
              </p>
            </>
          ),
        },
        {
          id: "verify-row",
          title: "Check the saved row",
          body: (
            <>
              <p>
                Clear the filter and look at the <strong>Database</strong> column. It should show the
                connection you selected. The <code>id</code> column contains the generated identifier for
                this row.
              </p>
              <p>
                If your note is missing, check the database and schema, clear any filters, and refresh
                before inserting again. This helps avoid creating the same note twice.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
