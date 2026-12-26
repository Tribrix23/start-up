import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";

import { Demo } from "@/components/docs/signal-demo";

import { securityGuides, guideMetadata } from "@/lib/docs/monitoring-security";
const page = securityGuides["encryption"];
export const metadata = guideMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="tls" />}
      sections={[
        {
          id: "settings",
          title: "Read the security indicators",
          body: (
            <>
              <p>
                Open <strong>Cluster Settings → Security</strong>. The three indicators answer different
                questions about a saved connection.
              </p>
              <ul>
                <li>
                  <strong>Database TLS</strong> requires an encrypted connection to the external database.
                </li>
                <li>
                  <strong>Certificate verification</strong> checks the provider’s certificate chain and the
                  hostname used to reach it. Both checks are required.
                </li>
                <li>
                  <strong>Credential encryption</strong> reports whether Pollybase has the key material
                  needed to protect saved database credentials.
                </li>
              </ul>
              <p>
                These indicators describe the connector and credential storage. Check the database provider
                separately for the encryption policy on its disks and snapshots.
              </p>
            </>
          ),
        },
        {
          id: "test",
          title: "Test a connection",
          body: (
            <>
              <p>
                Use the hostname from the provider’s connection settings. In{" "}
                <strong>Connect database</strong>, enter the connection details and run the test. Pollybase
                checks the secure connection, authenticates and sends a small probe. Testing alone leaves
                the connection unsaved.
              </p>
              <p>
                If certificate verification fails, compare the host with the provider’s current endpoint. A
                custom alias or an IP address can reach a server whose certificate covers a different name.
                Check the provider’s certificate chain and endpoint before retrying.
              </p>
              <Tip>
                Keep verification enabled. An encrypted link to the wrong server would still send
                information to the wrong destination. See the{" "}
                <a href="https://cheatsheetseries.owasp.org/cheatsheets/Transport_Layer_Security_Cheat_Sheet.html">
                  OWASP TLS guidance
                </a>{" "}
                for more background.
              </Tip>
            </>
          ),
        },
        {
          id: "stored",
          title: "Save a credential",
          body: (
            <>
              <p>
                Saving repeats the connection checks. When they succeed, Pollybase protects the connection
                URI with AES-256-GCM before storing it. The URI contains the credentials and approved
                connection options. Connection listings show information such as name, hostname and
                verification status while keeping the saved secret private.
              </p>
              <Demo scene="vault" />
              <p>
                If the credential encryption indicator is unavailable, a successful network test alone
                cannot complete the save. Contact the deployment operator to restore the configured key.
                Keep the original key available for existing encrypted records.
              </p>
            </>
          ),
        },
        {
          id: "recovery",
          title: "Plan for recovery",
          body: (
            <>
              <p>
                Database passwords, <Link href="/docs/security/api-keys">cluster API keys</Link> and
                encrypted backups have distinct lifecycles. Replacing an application key does not rotate the
                provider password. When a database password changes, update the saved connection and retest
                it.
              </p>
              <p>
                For a{" "}
                <Link href="/docs/scaling-and-reliability/backups-and-recovery">
                  backup recovery exercise
                </Link>
                , verify that the service can decrypt and restore a separate copy. An archive stored on an
                external provider still depends on Pollybase’s recovery metadata and key material.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
