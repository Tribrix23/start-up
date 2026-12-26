import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";

import { Demo } from "@/components/docs/signal-demo";

import { securityGuides, guideMetadata } from "@/lib/docs/monitoring-security";
const page = securityGuides["api-keys"];
export const metadata = guideMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="keys" />}
      sections={[
        {
          id: "identity",
          title: "Choose the credential",
          body: (
            <>
              <p>
                A cluster API key identifies a service calling Pollybase. For a notes app, your backend
                holds the key and the browser signs in to your app. The password used to connect a
                PostgreSQL database belongs to a separate connection.
              </p>
              <p>
                Create a distinct key for each service you may need to revoke independently. For example, a
                reporting job can use <code>notes-reporter</code> while the editor uses{" "}
                <code>notes-editor</code>. A clear name helps you locate the right key during a rotation.
              </p>
            </>
          ),
        },
        {
          id: "create",
          title: "Create a key",
          body: (
            <>
              <ol>
                <li>
                  Open <strong>Cluster Settings → API Keys</strong>. Check the cluster name, then choose the
                  development or production key action for your environment.
                </li>
                <li>
                  Enter a recognizable name and choose an expiration. Review the scopes below before
                  generating the key.
                </li>
                <li>
                  Copy the secret into your server’s secret manager when it appears. The key list will show
                  a prefix and status later. You cannot reveal the original value again.
                </li>
              </ol>
              <Tip>
                Keep the secret out of browser bundles, mobile builds, source control and logs. If you lose
                it, create a replacement and revoke the unused key.
              </Tip>
            </>
          ),
        },
        {
          id: "scopes",
          title: "Grant the right scopes",
          body: (
            <>
              <ul>
                <li>
                  <code>gateway:read</code> covers discovery, table descriptions and supported reads. A read
                  can use POST when it sends a filter.
                </li>
                <li>
                  <code>gateway:write</code> covers supported inserts, updates and deletes. Add read access
                  separately if the service must check the result.
                </li>
                <li>
                  <code>cluster:orchestrate</code> is a production scope for supported management actions.
                  Keep it out of a service that only handles application data.
                </li>
              </ul>
              <p>
                Use the <Link href="/docs/api-reference/authentication#verify">authentication check</Link>{" "}
                from the deployed server. Verify the returned cluster ID. A successful read confirms that
                specific permission.
              </p>
            </>
          ),
        },
        {
          id: "rotate",
          title: "Replace a working key",
          body: (
            <>
              <p>
                For routine rotation, create the replacement, update the secret for every instance and
                background worker, then confirm the service can make its expected requests. Find the old
                prefix in Settings, choose <strong>Revoke</strong> and confirm. Watch for failed requests
                from a process that still uses the old value.
              </p>
              <p>
                If a secret was exposed, revoke it immediately. Replace it wherever it was deployed, review{" "}
                <Link href="/docs/monitoring/logs-and-alerts">recent activity</Link> and remove the exposed
                value from its original location. See the{" "}
                <a href="https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html">
                  OWASP secrets management guide
                </a>{" "}
                for rotation practices.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
