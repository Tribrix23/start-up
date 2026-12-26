import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/api-demo";
import { Endpoint } from "@/components/docs/api-endpoint";
import { apiGuides, apiMetadata } from "@/lib/docs/api-reference";
const page = apiGuides["authentication"];
export const metadata = apiMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="scope" />}
      sections={[
        {
          id: "key",
          title: "Create a cluster key",
          body: (
            <>
              <p>
                Each request carries a key for one cluster. For a notes app, the browser asks your server to
                list notes. Your server checks who signed in and which notes they can see, then calls
                Pollybase with its own key.
              </p>
              <ol>
                <li>
                  Open the cluster and choose <strong>Cluster Settings → API Keys</strong>. Create a key
                  named for the service that will use it, such as <code>notes-reader</code>.
                </li>
                <li>
                  Choose the environment and grant <code>gateway:read</code> for this walkthrough. Set an
                  expiry that fits your rotation schedule.
                </li>
                <li>
                  Store the key as <code>POLLYBASE_API_KEY</code> in your server’s secret settings. Copy the
                  cluster endpoint from <strong>Connect</strong> into <code>POLLYBASE_URL</code>.
                </li>
              </ol>
              <Tip>
                Keep the key out of client bundles, mobile apps, URLs, screenshots, and logs. A browser
                session on the dashboard does not authenticate gateway requests.
              </Tip>
            </>
          ),
        },
        {
          id: "permissions",
          title: "Choose scopes",
          body: (
            <>
              <p>
                The gateway checks the operation as well as the HTTP method. A read can use POST to carry a
                JSON filter.
              </p>
              <ul>
                <li>
                  <strong>gateway:read</strong> allows discovery, schema inspection, queries and record
                  reads.
                </li>
                <li>
                  <strong>gateway:write</strong> allows inserts, updates and deletes. A service that also
                  reads the result needs both scopes.
                </li>
              </ul>
              <p>
                For a public search box, keep the table and allowed columns on your server. Validate the
                search input and apply access rules there. A cluster scope alone cannot tell which notes
                belong to the signed-in user.
              </p>
            </>
          ),
        },
        {
          id: "verify",
          title: "Verify access",
          body: (
            <>
              <Endpoint method="GET" path="/" />
              <p>
                Run this in a shell with the two variables set. Send one space between <code>Bearer</code>{" "}
                and the key. No request body is needed.
              </p>
              <CodeSample language="bash" label="Shell · GET">{`curl -sS "$POLLYBASE_URL" \\
  -H "Authorization: Bearer $POLLYBASE_API_KEY"`}</CodeSample>
              <CodeSample language="json" label="200 · Selected fields">{`{
  "clusterId": "33333333-3333-4333-8333-333333333333",
  "version": "v1"
}`}</CodeSample>
              <p>
                Compare <code>clusterId</code> with the intended cluster before enabling writes. A
                successful read confirms the read scope only. You can now{" "}
                <Link href="/docs/api-reference/database-discovery">list available tables</Link>.
              </p>
            </>
          ),
        },
        {
          id: "rotation",
          title: "Replace a key",
          body: (
            <>
              <p>
                Create the replacement first. Deploy it to each server and worker, verify a read from the
                running service, and revoke the old key. If a key was exposed, revoke it immediately and
                replace it wherever it was used.
              </p>
              <p>
                For <strong>401</strong>, check whether the runtime loaded the secret and whether the key
                expired or was revoked. For <strong>403</strong>, compare the endpoint’s cluster and
                required scope with the key. Repeating the same request cannot grant a missing permission.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
