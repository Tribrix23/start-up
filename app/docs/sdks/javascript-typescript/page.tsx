import Link from "next/link";
import { Tip } from "@/components/docs/getting-started";
import { SdkGuide, CodeSample } from "@/components/docs/sdk-guide";
import { sdkMetadata } from "@/lib/docs/sdks";
export const metadata = sdkMetadata("javascript-typescript");
export default function Page() {
  return (
    <SdkGuide
      topic="javascript-typescript"
      examples={[
        {
          label: "Discover",
          steps: [
            ["code", "db.tables()"],
            ["server", "Gateway"],
            ["rows", "Tables"],
          ],
          result: "demo_notes · id, title",
          caption: "Discovery lets you find the table and its destination before asking for any rows.",
        },
        {
          label: "Select",
          steps: [
            ["table", "demo_notes"],
            ["code", "select()"],
            ["rows", "Page 1"],
          ],
          result: "2 rows · nextCursor available",
          caption:
            "The first page contains two notes in this example. Keep the cursor so you can ask for the next page.",
        },
        {
          label: "Next page",
          steps: [
            ["file", "Cursor"],
            ["code", "select()"],
            ["ok", "Last page"],
          ],
          result: "1 row · nextCursor = null",
          caption:
            "The same query continues after the previous page. A null cursor marks the end of this result.",
        },
      ]}
      sections={[
        {
          id: "connect",
          title: "Create a server client",
          body: (
            <>
              <p>
                Start with the <Link href="/docs/sdks/installation#node">Node.js package</Link> and set{" "}
                <code>POLLYBASE_URL</code> and <code>POLLYBASE_API_KEY</code> in the server environment. For
                this example you only need <code>gateway:read</code>. Use a test cluster with the{" "}
                <Link href="/docs/getting-started/explore-data">demo_notes table</Link>.
              </p>
              <p>
                Save the client in its own server module. That gives your routes a single place to read
                configuration and makes a missing variable easy to diagnose.
              </p>
              <CodeSample language="js" label="db.mjs">{`import { createClient } from "@pollybase/sdk";

const { POLLYBASE_URL, POLLYBASE_API_KEY } = process.env;
if (!POLLYBASE_URL || !POLLYBASE_API_KEY) {
  throw new Error("Missing Pollybase server settings");
}

export const db = createClient(
  POLLYBASE_URL, POLLYBASE_API_KEY
);`}</CodeSample>
              <p>
                Constructing the client checks the inputs locally. Your first gateway call is the point
                where the server can verify the key and its permissions.
              </p>
            </>
          ),
        },
        {
          id: "discovery",
          title: "Find the destination",
          body: (
            <>
              <p>
                Run <code>node inspect.mjs</code> in the same directory. Look for the connection that owns
                your test table and copy its ID into a server setting called <code>NOTES_DATABASE_ID</code>.
                This setting belongs to the example app.
              </p>
              <CodeSample language="js" label="inspect.mjs">{`import { db } from "./db.mjs";

const connections = await db.databases();
console.table(connections.map(({ id, name }) => ({ id, name })));
console.table(await db.tables());`}</CodeSample>
              <p>
                For an ordinary table, passing <code>databaseId</code> makes the target explicit even when
                two databases have the same table name. For a sharded collection, use the logical{" "}
                <code>collectionId</code> instead. Choose one target per call.
              </p>
            </>
          ),
        },
        {
          id: "select",
          title: "Read a page",
          body: (
            <>
              <p>
                Run the next file with <code>node notes.mjs</code>. A small limit makes pagination easy to
                see if you have at least three notes. Use a unique column for a predictable order.
              </p>
              <CodeSample language="js" label="notes.mjs">{`import { db } from "./db.mjs";

const databaseId = process.env.NOTES_DATABASE_ID;
if (!databaseId) throw new Error("Choose a database");

const notes = db.from("demo_notes", { databaseId });
const readPage = (cursor = null) =>
  notes.select(["id", "title"], {
    limit: 2,
    order: { column: "id" },
    cursor
  });

const first = await readPage();
console.table(first.rows);
if (first.nextCursor) {
  const second = await readPage(first.nextCursor);
  console.table(second.rows);
}`}</CodeSample>
              <p>
                Keep the target, filters, columns and ordering unchanged between pages. When a user changes
                the search, discard the old cursor. A page is a read at a point in time. Concurrent edits
                can affect what the next read returns.
              </p>
              <Tip>
                Keep this inspection script on your server. Before serving notes to users, authenticate the
                caller and apply a trusted row filter for the workspace they can access.
              </Tip>
            </>
          ),
        },
        {
          id: "types",
          title: "Generate TypeScript types",
          body: (
            <>
              <p>
                The installed CLI can turn table metadata into types for rows, inserts and updates. Run this
                from the server project with your environment variables loaded. The output file must be new.
              </p>
              <CodeSample
                language="sh"
                label="Server terminal"
              >{`npx pollybase-sdk types --out pollybase.types.ts`}</CodeSample>
              <p>
                For a cluster with one unambiguous <code>demo_notes</code> table, the generated{" "}
                <code>Tables</code> type lets your editor check the selected columns. This example assumes a
                TypeScript project with Node.js types and ESM imports.
              </p>
              <CodeSample
                language="ts"
                label="typed-notes.ts"
              >{`import { createTypedClient } from "@pollybase/sdk";
import type { Tables } from "./pollybase.types.js";

const { POLLYBASE_URL: url, POLLYBASE_API_KEY: key } = process.env;
if (!url || !key) throw new Error("Missing server settings");

const db = createTypedClient<Tables>(url, key);
export const readNotes = () =>
  db.from("demo_notes").select(["id", "title"]);`}</CodeSample>
              <p>
                Regenerate the types after a schema change. Compare the new file with the old one before
                replacing it. Review fields that can be null and keep high-precision database numbers as
                strings until your code can handle them safely.
              </p>
            </>
          ),
        },
        {
          id: "routing",
          title: "Inspect a surprising result",
          body: (
            <>
              <p>
                Use <code>await notes.describe()</code> to inspect columns and defaults. Use{" "}
                <code>await notes.explain()</code> to check the logical target and routing capabilities. If
                an asynchronous replica is behind, try a supported read with{" "}
                <code>consistency: &quot;strong&quot;</code> to request the source.
              </p>
              <p>
                For a failed request, keep the request ID and follow{" "}
                <Link href="/docs/sdks/error-handling">Error handling</Link>. A denied read and a successful
                read with no matching rows need different fixes.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
