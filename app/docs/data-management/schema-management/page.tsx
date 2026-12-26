import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";

import { Demo } from "@/components/docs/operations-demo";

import { dataGuides, operationsMetadata } from "@/lib/docs/operations";
const page = dataGuides["schema-management"];
export const metadata = operationsMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="relations" />}
      sections={[
        {
          id: "names",
          title: "Locate the schema",
          body: (
            <>
              <p>
                A schema groups objects inside one database. In <code>public.demo_notes</code>,{" "}
                <code>public</code> is the schema and <code>demo_notes</code> is the table. Two databases
                can both contain this exact name and have different columns.
              </p>
              <p>
                Choose the database in <strong>Data Workspace</strong> and open the schema picker in
                Explorer. The list can include a schema with zero visible tables. For a missing PostgreSQL
                schema, check the connection role’s <code>USAGE</code> privilege and its access to the
                tables. Internal schemas are excluded.
              </p>
            </>
          ),
        },
        {
          id: "relationship",
          title: "Trace a foreign key",
          body: (
            <>
              <p>
                Open <strong>Schema</strong>. Drag the background to pan, move cards to arrange the diagram,
                and use the minimap to return to a group of tables. Moving a card only changes the view.
              </p>
              <p>
                Start at <code>items.category_id</code> and follow the relationship to{" "}
                <code>categories.id</code>. Many items can carry the same category ID. A change to the
                category’s display name leaves those references intact because they store the ID.
              </p>
              <p>
                Before deleting a parent, inspect the foreign key’s delete rule. Depending on the
                constraint, PostgreSQL may reject the deletion, remove matching items, or clear a nullable
                reference.
              </p>
            </>
          ),
        },
        {
          id: "column",
          title: "Add a column safely",
          body: (
            <>
              <ol>
                <li>
                  Go back to Explorer and select your ordinary <code>public.demo_notes</code> test table.
                </li>
                <li>
                  Choose <strong>Insert → Insert column</strong>. Name the column <code>summary</code>,
                  choose <code>text</code>, and enable <strong>Allow nulls</strong>. Leave the default
                  empty.
                </li>
                <li>
                  Review all affected databases and save. Refresh Explorer and check that the existing IDs
                  and titles are unchanged.
                </li>
              </ol>
              <Demo scene="nullable" />
              <p>
                Older rows can now have a missing summary. Update the app to handle that case before writing
                new values. If you later require a summary, populate and verify the existing rows first.
              </p>
            </>
          ),
        },
        {
          id: "constraints",
          title: "Check policy restrictions",
          body: (
            <>
              <p>
                Column changes can apply to all members of a policy. For an enrolled sharded table, the
                add-column path accepts nullable scalar fields without defaults or extra constraints. Keep
                the current key structure intact.
              </p>
              <Tip>
                Native replication does not automatically publish a schema change to the destination. Plan
                changes on both sides with the{" "}
                <Link href="/docs/scaling-and-reliability/replication">replication guide</Link>. If a
                multi-database operation stops partway through, check each database before retrying.
              </Tip>
            </>
          ),
        },
      ]}
    />
  );
}
