import Link from "next/link";
import { GuidePage } from "@/components/docs/getting-started";
import { Demo } from "@/components/docs/resource-demo";
import { CodeSample } from "@/components/docs/sdk-guide";

import { resources, guideMetadata } from "@/lib/docs/resources";
const page = resources["examples"];
export const metadata = guideMetadata(page);

export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "setup",
          title: "Prepare sample notes",
          body: (
            <>
              <p>
                Use a test PostgreSQL database with the{" "}
                <Link href="/docs/getting-started/explore-data">demo_notes table</Link>. Give four notes the
                titles Agenda, Budget, Design and Review. The examples read only <code>id</code> and{" "}
                <code>title</code>. You can also use existing sample rows.
              </p>
              <p>
                Install the supplied <Link href="/docs/sdks/installation">JavaScript SDK</Link> and use
                Node.js 20.3 or later. Set <code>POLLYBASE_URL</code> to the endpoint from Connect and{" "}
                <code>POLLYBASE_API_KEY</code> to a server-side read key. Put the next three blocks in order
                in <code>notes.mjs</code>.
              </p>
            </>
          ),
        },
        {
          id: "catalog",
          title: "Find the right database",
          body: (
            <>
              <CodeSample
                label="1 · Find a table"
                language="javascript"
              >{`import { createClient } from "@pollybase/sdk";

const db = createClient(
  process.env.POLLYBASE_URL,
  process.env.POLLYBASE_API_KEY
);

const matches = (await db.tables()).filter(
  t => t.kind === "postgres" && t.name === "demo_notes"
);
if (matches.length !== 1 || !matches[0].databaseId) {
  throw new Error("Choose one demo_notes database first.");
}

const notes = db.from("demo_notes", {
  databaseId: matches[0].databaseId
});`}</CodeSample>
              <p>
                If the check stops the script, inspect the{" "}
                <Link href="/docs/api-reference/database-discovery">table catalog</Link>. For multiple
                matches, extend the filter to compare <code>t.databaseId</code> with your approved test
                database ID. Avoid choosing a database by list position.
              </p>
            </>
          ),
        },
        {
          id: "first",
          title: "Read the first two titles",
          body: (
            <>
              <CodeSample label="2 · Read a page" language="javascript">{`const columns = ["id", "title"];
const options = { limit: 2, order: { column: "title" } };
const first = await notes.select(columns, options);
console.table(first.rows);`}</CodeSample>
              <p>
                Sorting by title places Agenda and Budget first for this sample. The gateway returns a
                cursor when there is another page. Treat it as an opaque value and pass it back unchanged.
              </p>
              <Demo scene="pages" />
            </>
          ),
        },
        {
          id: "more",
          title: "Follow the cursor",
          body: (
            <>
              <CodeSample label="3 · Continue" language="javascript">{`if (first.nextCursor) {
  const second = await notes.select(columns, {
    ...options,
    cursor: first.nextCursor
  });
  console.table(second.rows);
}`}</CodeSample>
              <p>
                Run <code>node notes.mjs</code> from the server project. With exactly four sample notes, the
                second table shows Design and Review. With two or fewer rows, the script skips the second
                call.
              </p>
              <p>
                If the user changes the sort or filters, discard the old cursor and start again. Concurrent
                edits can affect subsequent pages. See{" "}
                <Link href="/docs/api-reference/pagination-and-sorting">Pagination &amp; sorting</Link> or{" "}
                <Link href="/docs#frameworks">choose a framework</Link> to use the result in an app.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
