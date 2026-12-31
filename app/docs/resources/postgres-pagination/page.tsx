import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { resources, guideMetadata } from "@/lib/docs/resources";

const page = resources.pagination;
export const metadata = guideMetadata(page);

export default function Page() {
  return <GuidePage page={page} sections={[
    {
      id: "setup",
      title: "Build a five-order queue",
      body: <>
        <p>An operator opens two orders at a time. While they pack the first two, a colleague
          removes one from the queue. Which order will the operator see next?</p>
        <p><a href="/examples/postgres-pagination.sql" download>Download the PostgreSQL lab</a>.
          Run it in a fresh <code>psql</code> session. The script works in a temporary table
          and rolls back at the end. To follow along by hand, use the same session for all three steps.</p>
        <CodeSample language="sql" label="PostgreSQL · Set up a temporary queue">{`BEGIN;
CREATE TEMP TABLE packing_queue (
  id integer PRIMARY KEY,
  item text NOT NULL
);
INSERT INTO pg_temp.packing_queue (id, item) VALUES
  (41, 'Notebook'), (42, 'Pencil'), (43, 'Ruler'),
  (44, 'Eraser'), (45, 'Folder');

SELECT id, item FROM pg_temp.packing_queue
ORDER BY id LIMIT 2;`}</CodeSample>
        <p>The first page contains 41 and 42. Keep <code>42</code>, the last ID you actually showed.</p>
      </>,
    },
    {
      id: "offset",
      title: "See how OFFSET skips the ruler",
      body: <>
        <CodeSample language="sql" label="PostgreSQL · Simulate a completed order">{`DELETE FROM pg_temp.packing_queue WHERE id = 41;
SELECT id, item FROM pg_temp.packing_queue
ORDER BY id LIMIT 2 OFFSET 2;`}</CodeSample>
        <p>The remaining IDs are 42, 43, 44 and 45. Skipping two positions discards both 42
          and 43. The operator sees the eraser and folder. Nobody saw the ruler.</p>
      </>,
    },
    {
      id: "cursor",
      title: "Continue after the last displayed ID",
      body: <>
        <CodeSample language="sql" label="PostgreSQL · Keyset pagination">{`SELECT id, item FROM pg_temp.packing_queue
WHERE id > 42 ORDER BY id LIMIT 2;

SELECT id, item FROM pg_temp.packing_queue
WHERE id > 44 ORDER BY id LIMIT 2;
ROLLBACK;`}</CodeSample>
        <p>The second page now returns 43 and 44. The final page returns 45. The primary key
          provides a unique order and an index for the range lookup. The next request can compare
          against 42 even if someone has since deleted that row.</p>
        <Tip>Keep the sort key stable. A row inserted behind the cursor will be missed. For a
          point-in-time export, use a consistent database snapshot. For multiple workers, use an
          atomic claim operation to prevent two people from packing the same order.</Tip>
      </>,
    },
    {
      id: "workspace",
      title: "Try the read in Pollybase",
      body: <>
        <p>Temporary tables belong to a single PostgreSQL session. For the dashboard version, use
          a disposable PostgreSQL database and <Link href="/docs/data-management/table-editor">create a table</Link>{" "}
          named <code>public.packing_queue</code> with an integer primary key <code>id</code> and
          text column <code>item</code>. Enter the five rows above. Leave all five in place.</p>
        <p>In <Link href="/docs/data-management/sql-editor">Data Workspace → SQL</Link>, select that database
          and run this read. You should get the ruler and eraser regardless of whether order 41 exists.</p>
        <CodeSample language="sql" label="Pollybase SQL editor · Read only">{`SELECT id, item FROM public.packing_queue
WHERE id > 42 ORDER BY id LIMIT 2;`}</CodeSample>
        <p>When using the <Link href="/docs/api-reference/pagination-and-sorting">Pollybase Table API</Link>,
          pass the cursor returned by the API. The integer above is specific to the SQL example.</p>
      </>,
    },
  ]} />;
}
