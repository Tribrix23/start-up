import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/operations-demo";

import { dataGuides, operationsMetadata } from "@/lib/docs/operations";
const page = dataGuides["import-and-export"];
export const metadata = operationsMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "file",
          title: "Prepare a CSV",
          body: (
            <>
              <p>
                Start with an ordinary <code>public.demo_notes</code> table from the{" "}
                <Link href="/docs/data-management/table-editor">Table Editor guide</Link>. It should have a
                text title and a UUID primary key with a default. Save this sample as <code>notes.csv</code>{" "}
                in a plain text editor.
              </p>
              <CodeSample language="csv" label="notes.csv">{`title
"Review copy, then publish"
"Call the ""Design"" team"
Check the release date`}</CodeSample>
              <p>
                The comma in the first title belongs to the value, so the entire field is quoted. A doubled
                quote produces a literal quote in the second title. The file leaves out the ID column so the
                database can generate IDs.
              </p>
              <ul>
                <li>
                  Use unique headers that match existing column names exactly. Every row needs the same
                  number of fields as the header.
                </li>
                <li>
                  Include 1–100 data rows per file and keep the file within 200,000 bytes. Repeat the header
                  in every batch.
                </li>
                <li>
                  Empty fields become empty strings. For a database default, omit the column entirely. For a
                  single missing value, use the row editor’s NULL option where allowed.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "import",
          title: "Load and verify",
          body: (
            <>
              <ol>
                <li>
                  Open <strong>Explorer</strong>, select the test table, then choose{" "}
                  <strong>Insert → Import data from CSV</strong>.
                </li>
                <li>
                  Check the destination and select the file. Look for three rows ready to import. If the
                  count differs, review the quotes and line breaks before proceeding.
                </li>
                <li>
                  Select <strong>Import rows</strong>. After it completes, refresh and find each title.
                  Check the comma, quotes and generated IDs.
                </li>
              </ol>
              <Demo scene="csv" />
              <Tip>
                If a connection drops during import, inspect the destination before repeating the batch. Two
                inserts with generated UUIDs can create two copies of the same title.
              </Tip>
            </>
          ),
        },
        {
          id: "export",
          title: "Export through the API",
          body: (
            <>
              <p>
                For a portable data file, use a server-side script. This example writes one JSON object per
                line to <code>notes.jsonl</code>. It exports only IDs and titles. Explorer’s CSV importer
                expects CSV, so convert the file before using that importer.
              </p>
              <p>
                Save this as <code>export-notes.mjs</code>. Set <code>POLLYBASE_URL</code>, a{" "}
                <Link href="/docs/api-reference/authentication">read-only key</Link> in{" "}
                <code>POLLYBASE_API_KEY</code>, and the{" "}
                <Link href="/docs/api-reference/database-discovery">database ID</Link> in{" "}
                <code>DATABASE_ID</code>. Run <code>node export-notes.mjs</code> with Node.js 20 or later in
                a private directory.
              </p>
              <CodeSample
                language="javascript"
                label="export-notes.mjs"
              >{`import { open } from "node:fs/promises";

const { POLLYBASE_URL, POLLYBASE_API_KEY, DATABASE_ID } = process.env;
if (!POLLYBASE_URL || !POLLYBASE_API_KEY || !DATABASE_ID) {
  throw new Error("Missing cluster URL, read key or database ID");
}

const file = await open("notes.jsonl", "wx", 0o600);
let cursor = "";
let count = 0;
try {
  do {
    const response = await fetch(POLLYBASE_URL + "/v1/table/select", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + POLLYBASE_API_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        databaseId: DATABASE_ID, table: "demo_notes",
        columns: ["id", "title"], limit: 100, cursor
      }),
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const page = await response.json();
    for (const row of page.rows) {
      await file.writeFile(JSON.stringify(row) + "\\n");
      count++;
    }
    cursor = page.nextCursor;
  } while (cursor);
} finally {
  await file.close();
}
console.log("Rows exported", count);`}</CodeSample>
            </>
          ),
        },
        {
          id: "check",
          title: "Check your file",
          body: (
            <>
              <p>
                The script refuses to overwrite an existing file. If it stops before printing the final
                count, treat the file as partial. Keep it separate and use a new filename for the next run.
                Compare the row count and a few IDs against the source.
              </p>
              <p>
                Pages can see changes made while the export runs. Pause edits for a consistent small export.
                If you need a recoverable table with its structure, use{" "}
                <Link href="/docs/scaling-and-reliability/backups-and-recovery">Backups & recovery</Link>.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
