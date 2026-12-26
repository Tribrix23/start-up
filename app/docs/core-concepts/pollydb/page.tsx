import Link from "next/link";
import { CoreConcept, Tip } from "@/components/docs/getting-started";
import { conceptMetadata } from "@/lib/docs/concepts";

export const metadata = conceptMetadata("pollydb");

export default function Page() {
  return (
    <CoreConcept
      topic="pollydb"
      sections={[
        {
          id: "partition",
          title: "Your first partition",
          body: (
            <>
              <p>
                Suppose you want to save a few notes before you have a database server. Open{" "}
                <strong>Connect database</strong>, choose <strong>Pollybase</strong>, name the partition{" "}
                <code>notes</code> and choose how much space to reserve. Select{" "}
                <strong>Create partition</strong>.
              </p>
              <p>
                When the connection appears under <strong>Databases</strong>, you have a destination for
                your data. The partition uses the cluster’s region. Pollybase handles its connection, so you
                can start working without finding a host, port or provider password.
              </p>
              <p>
                Within that partition you can store individual JSON documents or create tables with columns.
                Switch between the two views above to see how the same note would look in each. Changing the
                example leaves your real data untouched.
              </p>
            </>
          ),
        },
        {
          id: "documents",
          title: "JSON records",
          body: (
            <>
              <p>
                Use a record when your application normally fetches a whole object by a known key. A good
                example is a set of preferences for the notes editor. Give the preferences a key such as{" "}
                <code>editor-settings</code> and a JSON value such as{" "}
                <code>{'{"theme":"light","fontSize":16}'}</code>.
              </p>
              <p>
                Use <strong>Manage records</strong> to inspect the built-in records. The key identifies the
                document. The value holds its fields. A second document can contain different fields, so you
                can add preferences as the editor grows.
              </p>
              <Tip>
                A field inside a JSON value belongs to that document. If you add a color to one note, the
                other documents keep their original fields.
              </Tip>
            </>
          ),
        },
        {
          id: "tables",
          title: "Tables and rows",
          body: (
            <>
              <p>
                Choose a table when many entries share a structure. A list of notes has a title for every
                row, and each note needs a stable identity even when two people type the same title.
              </p>
              <ol>
                <li>
                  Open <strong>Data Workspace → Explorer</strong> and choose the <code>notes</code> database
                  and the <code>public</code> schema.
                </li>
                <li>
                  Select <strong>New table</strong>. Under <strong>Apply to</strong>, confirm that only your
                  test database is selected.
                </li>
                <li>
                  Name the table <code>demo_notes</code>. Keep the generated UUID for <code>id</code>, add a{" "}
                  <code>title</code> column of type <code>text</code> and create the table.
                </li>
                <li>
                  Use <strong>Insert → Insert row</strong> to save a title. Leave the ID at its default.
                  Refresh Explorer and find your title beside the generated ID.
                </li>
              </ol>
              <p>
                The table and the built-in records can coexist. Saving a document under a key does not add a
                row to <code>demo_notes</code>. If an entry seems missing, check which of the two places you
                used.
              </p>
            </>
          ),
        },
        {
          id: "capacity",
          title: "Reserved and used space",
          body: (
            <>
              <p>
                Suppose you reserve 300 MB and save 80 MB of records. Those records fit inside the
                reservation. Your partition has 220 MB left for growth, and the reservation counts as 300 MB
                toward the account allowance.
              </p>
              <p>
                Removing records makes room inside the partition. To give the unused capacity to another
                project, reduce the allocation in <strong>Cluster Settings → Infrastructure</strong>. The{" "}
                <Link href="/docs/core-concepts/storage-partitions">partition calculator</Link> shows how
                much space that releases.
              </p>
            </>
          ),
        },
        {
          id: "isolation",
          title: "What isolation means",
          body: (
            <>
              <p>
                A partition gives you a named storage destination. In an isolated PollyDB deployment, the
                partition has a PostgreSQL database and a restricted database role. The role limits what the
                connection can access.
              </p>
              <p>
                Several databases can still share a PostgreSQL server. A separate database can share CPU,
                disk activity and the server’s write-ahead log with other databases. A larger partition
                gives you more room for data. It does not reserve a faster processor.
              </p>
            </>
          ),
        },
        {
          id: "choice",
          title: "When to connect a provider",
          body: (
            <>
              <p>
                PollyDB is a useful starting point for a new app. If your notes already live in PostgreSQL
                and you want to keep managing that server,{" "}
                <Link href="/docs/core-concepts/databases">connect the existing database</Link>. You can use
                it alongside PollyDB in the same cluster.
              </p>
              <p>
                Give the connections distinct names. Before you write, check the destination in Explorer.
                Connecting a provider leaves the original notes where they are.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
