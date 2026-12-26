import Link from "next/link";
import GettingStarted, { Tip } from "@/components/docs/getting-started";
import SetupPreview from "@/components/docs/setup-preview";
import { guides, guideMetadata } from "@/lib/docs/getting-started";

export const metadata = guideMetadata("database");

export default function Page() {
  return (
    <GettingStarted
      guide="database"
      illustration={<SetupPreview mode="database" />}
      sections={[
        {
          id: "provider",
          title: "Choose your provider",
          body: (
            <>
              <p>
                Open <code>notes-demo</code> from your cluster list. If you don’t have a workspace yet,{" "}
                <Link href={guides.cluster.href}>create a cluster</Link> first.
              </p>
              <p>
                Select <strong>Connect database</strong> in the top bar. Pick the provider that matches your
                setup.
              </p>
              <ul>
                <li>
                  <strong>Pollybase</strong> creates a new PollyDB partition using your plan’s storage.
                </li>
                <li>
                  <strong>PostgreSQL / AWS RDS, Neon, or Supabase</strong> connects an existing database
                  using credentials from that provider.
                </li>
              </ul>
              <p>
                MongoDB Atlas is also available in the provider list. For the table walkthrough in the next
                guide, use PollyDB or PostgreSQL.
              </p>
            </>
          ),
        },
        {
          id: "pollydb",
          title: "Start with PollyDB",
          body: (
            <>
              <p>
                Choose this path for a new project. A partition is a named share of your available storage.
              </p>
              <ol>
                <li>
                  Select <strong>Pollybase</strong>. Check the inherited cluster region and enter{" "}
                  <code>notes</code> as the partition name.
                </li>
                <li>
                  Review the available space and adjust <strong>Partition size</strong>. The smallest
                  available size is enough for this example.
                </li>
                <li>
                  Select <strong>Create partition</strong>. When the Databases page opens, look for{" "}
                  <strong>notes</strong>. You can now skip to <Link href="#verify">Check the connection</Link>.
                </li>
              </ol>
              <Tip>
                Storage is shared across your account. If the slider is unavailable, review existing
                allocations and backups, then select <strong>Refresh allowance</strong>.
              </Tip>
            </>
          ),
        },
        {
          id: "postgresql",
          title: "Use existing PostgreSQL",
          body: (
            <>
              <p>
                Choose this path if you already have a test database. Open the connection details in your
                provider’s dashboard, then choose the matching provider in Pollybase.
              </p>
              <ol>
                <li>
                  Enter a <strong>Display name</strong> such as <code>notes</code>. This label helps you
                  find the connection in Pollybase. Your database keeps its original name.
                </li>
                <li>
                  Under <strong>Connection string</strong>, paste the provider’s connection URI.
                  Alternatively, select <strong>Host &amp; credentials</strong> and enter the host, port,
                  database name, username, and password separately.
                </li>
                <li>
                  Select <strong>Test connection</strong>. Pollybase checks authentication and verifies the
                  server certificate and hostname.
                </li>
                <li>
                  After the test succeeds, select <strong>Save database</strong>. Pollybase verifies the
                  connection again and returns you to Databases.
                </li>
              </ol>
              <Tip>
                <strong>Test connection</strong> leaves the credentials unsaved. If the test fails, confirm
                the provider and hostname match. For passwords with special characters, try the separate
                credential fields with the original password.
              </Tip>
            </>
          ),
        },
        {
          id: "verify",
          title: "Check the connection",
          body: (
            <>
              <p>
                Open <strong>Data Workspace → Explorer</strong>. Select <strong>notes</strong> in the
                database picker, then choose the <code>public</code> schema.
              </p>
              <p>
                A new partition can have no user tables yet. If you expected existing tables, check the
                database, schema, and connection role’s permissions. Once you can select the destination,
                you’re ready to <Link href={guides.explore.href}>create your notes table</Link>.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
