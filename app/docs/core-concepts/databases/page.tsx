import Link from "next/link";
import { CoreConcept, Tip } from "@/components/docs/getting-started";
import { conceptMetadata } from "@/lib/docs/concepts";

export const metadata = conceptMetadata("databases");

export default function Page() {
  return (
    <CoreConcept
      topic="databases"
      sections={[
        {
          id: "connection",
          title: "What you connect",
          body: (
            <>
              <p>
                Say your provider hosts a PostgreSQL database named <code>postgres</code>. You can give its
                connection the label <code>main</code> in Pollybase. The provider still knows it as{" "}
                <code>postgres</code>. The label helps you recognize it in the dashboard.
              </p>
              <p>
                Now connect a second database called <code>archive</code>. You can browse both in the same
                workspace. Each connection uses its own credentials and can expose a different set of
                tables, even when both databases use the same provider.
              </p>
              <ul>
                <li>
                  Choose <Link href="/docs/core-concepts/pollydb">PollyDB</Link> to create storage inside
                  your cluster.
                </li>
                <li>Choose your PostgreSQL provider to work with existing schemas, tables and rows.</li>
                <li>
                  For MongoDB, think in terms of collections and documents. The PostgreSQL table examples
                  below apply to relational connections.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "address",
          title: "Finding the right table",
          body: (
            <>
              <p>
                Read a table address from the outside in. In <code>main → public → notes</code>,{" "}
                <strong>main</strong> picks the database, <strong>public</strong> picks a schema inside it
                and <strong>notes</strong> picks a table in that schema. A schema is a way to organize
                tables within a database.
              </p>
              <p>
                The archive can also have a <code>public.notes</code> table. Its rows and columns are
                independent. Switch between Main and Archive above. The table name stays the same, but you
                see a different note.
              </p>
              <Tip>
                Two rows can even share an ID if they live in separate databases. Keep the database ID with
                the row ID when you give a user an edit or delete button.
              </Tip>
            </>
          ),
        },
        {
          id: "verify",
          title: "Test and save",
          body: (
            <>
              <ol>
                <li>
                  Open <strong>Connect database</strong> and choose the provider. Give the connection a
                  label that describes its purpose.
                </li>
                <li>
                  Use the connection string from the provider or enter the host and credentials
                  individually. Check the database name and port against the provider’s settings.
                </li>
                <li>
                  Select <strong>Test connection</strong>. This checks whether Pollybase can connect with
                  those settings. You can still correct them before saving.
                </li>
                <li>
                  Select <strong>Save database</strong>. Pollybase verifies the connection again as it
                  saves. Open <strong>Databases</strong> to confirm the new entry.
                </li>
              </ol>
              <p>
                If the test fails after you paste a password into a connection string, check for characters
                such as <code>@</code> or <code>/</code>. They have special meaning in a URI. Use the
                provider’s encoded URI or enter the original password in the separate password field.
              </p>
            </>
          ),
        },
        {
          id: "compare",
          title: "Compare two databases",
          body: (
            <>
              <p>
                In <strong>Data Workspace → Explorer</strong>, open the database picker and select both
                connections. Choose <code>public</code> and open <code>notes</code>. Look at the Database
                column before comparing rows.
              </p>
              <p>
                Use the picker to isolate one connection at a time. If a field is missing from the archive,
                compare the column definitions under <strong>Schema</strong>. A shared table name alone
                tells you nothing about whether the two versions have the same columns or constraints.
              </p>
              <p>
                When an application uses the Table API, find the database ID through database discovery and
                pass it as <code>databaseId</code> for an ambiguous table. This keeps the destination
                explicit if you later connect a third database with a table of the same name.
              </p>
            </>
          ),
        },
        {
          id: "permissions",
          title: "When a table is missing",
          body: (
            <>
              <p>
                A verified connection means the database accepted the connection settings during the check.
                What you can read or change also depends on the privileges of the connected database role.
              </p>
              <ul>
                <li>
                  <strong>No table listed?</strong> Check the cluster, database selection, schema and table
                  filter. Then check that the role can access the schema and table.
                </li>
                <li>
                  <strong>Table visible but empty?</strong> Clear row filters, return to the first page and
                  confirm which database contains the expected row.
                </li>
                <li>
                  <strong>Reads work but writes fail?</strong> Check the role’s write privileges, required
                  fields and constraints. For application requests, also check the cluster key’s
                  permissions.
                </li>
              </ul>
              <p>
                Once both connections show the expected data, open{" "}
                <Link href="/docs/core-concepts/topology">Topology</Link> to see how you can link them
                through a policy.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
