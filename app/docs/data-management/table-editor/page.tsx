import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";

import { Demo } from "@/components/docs/operations-demo";

import { dataGuides, operationsMetadata } from "@/lib/docs/operations";
const page = dataGuides["table-editor"];
export const metadata = operationsMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "create",
          title: "Create a notes table",
          body: (
            <>
              <p>
                The table editing tools live in <strong>Data Workspace → Explorer</strong>. Use an ordinary
                PostgreSQL test database for this exercise. If you already created <code>demo_notes</code>{" "}
                in Getting started, open it and check its columns before continuing.
              </p>
              <ol>
                <li>
                  Select <code>public</code> and choose <strong>New table</strong> beside the schema picker.
                </li>
                <li>
                  Under <strong>Apply to</strong>, choose your test database and review the list of affected
                  connections. A policy can include databases outside the current Explorer view.
                </li>
                <li>
                  Name the table <code>demo_notes</code>. Keep the default <code>id</code> primary key and
                  turn on <strong>Generate UUID</strong>.
                </li>
                <li>
                  Select <strong>Add column</strong>, enter <code>title</code>, and choose <code>text</code>
                  . Select <strong>Create table</strong> and look for it in Explorer.
                </li>
              </ol>
            </>
          ),
        },
        {
          id: "add",
          title: "Insert a note",
          body: (
            <>
              <p>
                Open <strong>Insert → Insert row</strong>. Check the destination, leave the ID untouched,
                and type <code>Review the launch plan</code> as the title. Choose{" "}
                <strong>Insert row</strong>. On this table, leaving the ID out lets PostgreSQL supply its
                default.
              </p>
              <Demo scene="identity" />
              <p>
                Find your note in the grid and keep its generated ID. Two rows can have the same title. The
                ID gives you a reliable way to find this one after a rename.
              </p>
            </>
          ),
        },
        {
          id: "edit",
          title: "Edit a value",
          body: (
            <>
              <p>
                Double-click the title, check the database shown in the editor, and change the text to{" "}
                <code>Launch plan reviewed</code>. Save the change, refresh, and confirm that the ID is
                unchanged. If the workspace queues a cascade, wait for its result before verifying every
                affected copy.
              </p>
              <p>
                If a cell stays closed, check that you selected a public table and a writable row. Explorer
                prevents inline edits to primary keys and masked fields. A row without a usable edit token
                also stays read-only.
              </p>
              <Tip>
                For a sharded table, supply the required keys on insert. Check{" "}
                <Link href="/docs/scaling-and-reliability/sharding">the table’s routing rules</Link> before
                trying to change a field that determines where a record belongs.
              </Tip>
            </>
          ),
        },
        {
          id: "remove",
          title: "Remove a test row",
          body: (
            <>
              <p>
                Find the note by its ID and select only its checkbox. Review the selection count and
                database before choosing <strong>Delete row</strong>. Cancel if another record is selected
                or if you need to keep the example for the next guide.
              </p>
              <p>
                Deletion can also remove related rows through database constraints. A sharded delete applies
                to all copies of the record. If you proceed, refresh and search for the ID again. After an
                interrupted request, check the result before trying again.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
