import Link from "next/link";
import { Tip } from "@/components/docs/getting-started";
import { SdkGuide, CodeSample } from "@/components/docs/sdk-guide";
import { sdkMetadata } from "@/lib/docs/sdks";
export const metadata = sdkMetadata("configuration");
export default function Page() {
  return (
    <SdkGuide
      topic="configuration"
      examples={[
        {
          label: "Server",
          steps: [
            ["server", "App server"],
            ["key", "Cluster key"],
            ["table", "Gateway"],
          ],
          result: "POLLYBASE_URL",
          caption:
            "The server uses the full cluster endpoint from Connect. The SDK adds the API version and operation path.",
        },
        {
          label: "Mobile",
          steps: [
            ["app", "Device"],
            ["key", "User session"],
            ["server", "App API"],
          ],
          result: "https://app.example.com/api/notes",
          caption:
            "Provide the app origin and the resource notes separately. The mobile library builds the full application URL.",
        },
        {
          label: "Wrong URL",
          steps: [
            ["app", "Device"],
            ["file", "Gateway path"],
            ["alert", "Invalid origin"],
          ],
          result: "Use the application origin",
          caption:
            "A mobile origin cannot contain a gateway path. Use your server’s HTTPS origin and keep the cluster endpoint on the server.",
        },
      ]}
      sections={[
        {
          id: "server",
          title: "Set the server variables",
          body: (
            <>
              <p>
                Open your test cluster and choose <strong>Connect</strong>. Copy the complete endpoint,
                including the cluster reference when the address has a gateway path. In{" "}
                <strong>Cluster Settings → API Keys</strong>, create a key with <code>gateway:read</code>{" "}
                for discovery and reads.
              </p>
              <p>
                Configure the two names below in the server process. The values are placeholders. Replace
                the entire sample URL with the copied endpoint and store the real key through your
                deployment’s secret settings.
              </p>
              <CodeSample
                language="sh"
                label="Server environment example"
              >{`POLLYBASE_URL=https://your-host.example/api/gateway/pb-reference
POLLYBASE_API_KEY=replace-with-your-server-key`}</CodeSample>
              <p>
                The Node and Python clients add <code>/v1</code> to gateway operations. Leave it off the
                endpoint. Keep query parameters, fragments and credentials out of the URL. Use HTTPS for
                deployed servers.
              </p>
              <Tip>
                A file on your computer only affects a process that loads it. If a read works locally but
                fails after deployment, confirm the deployed service has both variables and has restarted
                with their current values.
              </Tip>
            </>
          ),
        },
        {
          id: "mobile",
          title: "Configure an app origin",
          body: (
            <>
              <p>
                For Kotlin, Swift or Dart, start with the HTTPS origin of your own application, such as{" "}
                <code>https://app.example.com</code>. Pass <code>notes</code> as the resource. The library
                builds <code>https://app.example.com/api/notes</code>.
              </p>
              <p>
                Supply a callback that returns the current application session token. Your server verifies
                that token and decides which notes the user may read. Only the server uses the cluster key.
                Avoid embedding it in frontend environment variables, app assets or build settings that
                reach the device.
              </p>
              <p>
                Use resource names such as <code>notes</code> or <code>notes/n1</code>. Pass search
                parameters separately. The native clients reject empty path segments and expect letters,
                digits, underscores or hyphens in each segment.
              </p>
            </>
          ),
        },
        {
          id: "timeouts",
          title: "Choose a time budget",
          body: (
            <>
              <p>
                Consider a screen that needs to show a result within a few seconds. Decide how much of that
                time the server can spend waiting for Pollybase. Allow time for the application to handle
                the result and return it to the phone.
              </p>
              <p>
                This Node example allows up to eight seconds for a gateway operation, including its retry
                wait. It permits one additional attempt for eligible failures.
              </p>
              <CodeSample
                language="js"
                label="Server client options"
              >{`import { createClient } from "@pollybase/sdk";

const db = createClient(
  process.env.POLLYBASE_URL,
  process.env.POLLYBASE_API_KEY,
  { timeout: 8000, maxRetries: 1, maxRetryDelay: 1000 }
);

console.log((await db.tables()).length);`}</CodeSample>
              <p>
                Version 0.4.0 defaults to a 22,000 ms timeout, two retries and a maximum retry delay of
                3,000 ms. Set <code>maxRetries</code> to zero if your application already manages retries.
                When the gateway asks for a longer wait than allowed, the client surfaces the error.
              </p>
            </>
          ),
        },
        {
          id: "platforms",
          title: "Compare client settings",
          body: (
            <>
              <ul>
                <li>
                  <strong>Python</strong> passes a timeout to its HTTP opener. The <code>Client</code>{" "}
                  constructor accepts seconds and defaults to 22.
                </li>
                <li>
                  <strong>Kotlin</strong> uses a five-second connect timeout and a 22-second read timeout.
                  These apply to different stages of a request.
                </li>
                <li>
                  <strong>Swift</strong> configures request and resource timeouts of 22 seconds on its
                  ephemeral session.
                </li>
                <li>
                  <strong>Dart</strong> accepts a <code>Duration</code> through the named{" "}
                  <code>timeout</code> argument. Its default is 22 seconds and separate network steps can
                  each take time.
                </li>
              </ul>
              <p>
                These settings control individual clients. A phone can stop waiting while your server is
                still handling a request. If a saved change matters, verify its outcome before submitting it
                again.
              </p>
            </>
          ),
        },
        {
          id: "check",
          title: "Verify without writing",
          body: (
            <>
              <ol>
                <li>
                  Run database discovery on the server. Confirm that you recognize the connection names for
                  this environment.
                </li>
                <li>Read a known test table. Pass its database ID if the name is ambiguous.</li>
                <li>
                  Call the application route as an authorized user. Then check that an invalid session
                  cannot read the same data.
                </li>
              </ol>
              <p>
                If one step fails, start there. The{" "}
                <Link href="/docs/sdks/error-handling">error guide</Link> shows how to separate
                configuration errors from temporary failures.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
