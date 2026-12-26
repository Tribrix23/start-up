import Link from "next/link";
import { Tip } from "@/components/docs/getting-started";
import { SdkGuide, CodeSample } from "@/components/docs/sdk-guide";
import { sdkMetadata } from "@/lib/docs/sdks";
export const metadata = sdkMetadata("error-handling");
export default function Page() {
  return (
    <SdkGuide
      topic="error-handling"
      examples={[
        {
          label: "Busy read",
          steps: [
            ["rows", "Read"],
            ["clock", "Wait"],
            ["ok", "Retry read"],
          ],
          result: "429 → 200",
          caption:
            "An eligible read can succeed after a short wait. Respect the server’s requested delay and the remaining time budget.",
        },
        {
          label: "Denied",
          steps: [
            ["key", "Request"],
            ["verify", "Access check"],
            ["alert", "Forbidden"],
          ],
          result: "403 · Check access",
          caption:
            "Sending the same credentials again leaves the permissions unchanged. Check the session or key scope first.",
        },
        {
          label: "Lost reply",
          steps: [
            ["file", "Write"],
            ["clock", "Timeout"],
            ["alert", "Check state"],
          ],
          result: "Outcome unknown",
          caption:
            "The database may have saved the change before the response was lost. Verify the original operation before sending another write.",
        },
      ]}
      sections={[
        {
          id: "locate",
          title: "Locate the failure",
          body: (
            <>
              <p>
                Imagine you tap Save and the phone shows a timeout. The request might have stopped on the
                device, in your application server or after the gateway sent the write to the database. A
                timeout tells you the caller stopped waiting. It cannot tell you which of those events
                occurred.
              </p>
              <p>
                Start with the operation, time and HTTP status. For a gateway request, capture the request
                ID when available and look for it in <strong>Logs &amp; Alerts</strong>. For a mobile
                request, check your application logs first. The application may have rejected the session
                before making a gateway call.
              </p>
            </>
          ),
        },
        {
          id: "details",
          title: "Capture useful details",
          body: (
            <>
              <p>
                In the Node SDK, catch <code>PollybaseError</code> separately from configuration or
                programming errors. This example uses the server module from the{" "}
                <Link href="/docs/sdks/javascript-typescript#connect">JavaScript guide</Link>. Keep the
                structured diagnostics on the server.
              </p>
              <CodeSample
                language="js"
                label="check-tables.mjs"
              >{`import { PollybaseError } from "@pollybase/sdk";
import { db } from "./db.mjs";

try {
  const tables = await db.tables();
  console.log(tables.length);
} catch (error) {
  if (!(error instanceof PollybaseError)) throw error;
  console.error({
    operation: "tables",
    status: error.status,
    code: error.code,
    requestId: error.requestId,
    retryable: error.retryable,
    retryAfter: error.retryAfter
  });
  process.exitCode = 1;
}`}</CodeSample>
              <Tip>
                Keep tokens, authorization headers, connection strings and row contents out of logs. A
                network failure may have no request ID. Keep the time and operation so you can still
                investigate.
              </Tip>
            </>
          ),
        },
        {
          id: "status",
          title: "Choose the next step",
          body: (
            <>
              <ul>
                <li>
                  <strong>400 or 404.</strong> Check the endpoint, resource, table name and target ID. For a
                  rejected query, verify the selected columns and filters.
                </li>
                <li>
                  <strong>401 or 403.</strong> Identify which service rejected the request. Refresh an
                  expired app session on the device. Check the cluster key and its scopes on the server.
                </li>
                <li>
                  <strong>409.</strong> Inspect the error code. For a version conflict, read the latest
                  record and decide whether the edit still makes sense.
                </li>
                <li>
                  <strong>429.</strong> Respect the retry delay. Limit concurrent requests and check for
                  duplicate fetches before raising the retry count.
                </li>
                <li>
                  <strong>502, 503 or 504.</strong> Check gateway and dependency health. A brief outage can
                  justify retrying a read. A write needs an outcome check.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "retries",
          title: "Retry a read",
          body: (
            <>
              <p>
                The Node client already retries eligible transient read failures within its configured
                limits. If you also add a loop around the SDK, each attempt can start another set of
                retries. Choose one layer to manage this.
              </p>
              <p>
                When you handle retries yourself, cap the attempts, increase the delay and add a small
                random variation so clients do not all return at once. Stop if the caller cancels the
                operation. For a failed list refresh, keep the current user’s last valid rows on screen and
                offer a retry.
              </p>
            </>
          ),
        },
        {
          id: "writes",
          title: "Resolve an uncertain write",
          body: (
            <>
              <p>
                Suppose the user creates a note titled Buy tea and the response disappears. A second insert
                could produce two notes with the same title. A title alone is a poor way to identify the
                first attempt.
              </p>
              <ol>
                <li>
                  Keep the original record ID or operation identifier when you have one. Show a pending
                  state while you check.
                </li>
                <li>
                  For an ordinary table, read from the source using the known primary key. If the result is
                  unclear, investigate before issuing a fresh insert.
                </li>
                <li>
                  For an operation that supports idempotency, reuse the original key and identical payload
                  when retrying the same change. For a versioned sharded update, keep the original{" "}
                  <code>ifMatch</code> value as well.
                </li>
                <li>
                  For a confirmed version conflict, fetch the new version and review the edit with the user.
                  A revised change is a new operation.
                </li>
              </ol>
              <p>
                The Node client excludes <code>COMMIT_UNKNOWN</code> from automatic retries. A retryable
                transport error alone never proves a write is safe to repeat.
              </p>
            </>
          ),
        },
        {
          id: "platforms",
          title: "Read platform errors",
          body: (
            <>
              <p>
                Python exposes <code>GatewayError.status</code>. The Django list helper can return a generic
                502 for several internal failures. Kotlin and Dart expose{" "}
                <code>PollybaseException.status</code> for application HTTP errors. Swift uses{" "}
                <code>PollybaseError.http</code>.
              </p>
              <p>
                When the status is successful but decoding fails, compare the body with the{" "}
                <Link href="/docs/sdks/overview#response">expected response</Link>. A missing field or a
                changed array wrapper needs a model or route fix.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
