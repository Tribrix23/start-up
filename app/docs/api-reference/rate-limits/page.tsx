import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/api-demo";

import { apiGuides, apiMetadata } from "@/lib/docs/api-reference";
const page = apiGuides["rate-limits"];
export const metadata = apiMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="queue" />}
      sections={[
        {
          id: "capacity",
          title: "Understand capacity",
          body: (
            <>
              <p>
                Concurrency counts work in progress. If two reads finish quickly, their slots become
                available for other requests immediately. A slow query occupies a slot longer, even when the
                number of requests per minute stays the same.
              </p>
              <p>
                On <strong>Starter Edge</strong>, each cluster allows five simultaneous data requests on Developer, seven on Pro and nine on Business or Enterprise across
                gateways. A new request can wait briefly for capacity, with a queue budget of 1.5 seconds.
                The configured request timeout is 15 seconds. These are separate limits. The number of
                pooled database connections measures something different.
              </p>
              <p>
                Account and gateway capacity checks can also reject work. Check the active compute tier in{" "}
                <strong>Cluster Settings → Infrastructure</strong> when diagnosing a busy cluster.
              </p>
            </>
          ),
        },
        {
          id: "response",
          title: "Recognize a 429",
          body: (
            <>
              <p>
                Inspect the HTTP status before using the result. A busy table route can return the following
                response body. Other handlers may supply only the error message.
              </p>
              <CodeSample language="json" label="429 · Example body">{`{
  "error": "Account busy.",
  "code": "RATE_LIMITED"
}`}</CodeSample>
              <p>
                When the response includes <code>Retry-After: 1</code>, wait at least one second before the
                next attempt. If that delay exceeds your application’s deadline, stop and let the caller try
                later.
              </p>
            </>
          ),
        },
        {
          id: "retry",
          title: "Retry a read",
          body: (
            <>
              <p>
                For a read without a retry hint, progressively increase the delay and add a small random
                offset so clients spread out their attempts. Choose one layer to manage retries.
              </p>
              <Demo scene="delay" />
              <CodeSample
                language="javascript"
                label="JavaScript SDK · Server"
              >{`import { createClient } from "@pollybase/sdk";

const client = createClient(
  process.env.POLLYBASE_URL,
  process.env.POLLYBASE_API_KEY,
  { timeout: 12000, maxRetries: 2, maxRetryDelay: 2000 }
);
const tables = await client.tables();`}</CodeSample>
              <p>
                Here the first request and up to two retries share a 12-second deadline. The SDK stops if a
                server hint asks for more than the configured two-second maximum delay. The two time
                settings use milliseconds.
              </p>
              <Tip>
                Table writes are not automatically retried by the JavaScript SDK. If the result is
                uncertain, <Link href="/docs/api-reference/insert-update-delete">check the row</Link> before
                sending another mutation.
              </Tip>
            </>
          ),
        },
        {
          id: "bursts",
          title: "Prevent repeat delays",
          body: (
            <>
              <ul>
                <li>
                  Share a single in-flight discovery request between components loading the same catalog.
                </li>
                <li>
                  Wait for typing to pause before searching. Cancel an older read when the user changes the
                  filter.
                </li>
                <li>
                  Fetch pages in order. Keep the current rows on screen while refreshing, and limit parallel
                  reads that share the cluster.
                </li>
                <li>
                  Track durations, request IDs, paths and response codes. Look for slow queries and
                  synchronized polling before raising concurrency.
                </li>
              </ul>
              <p>
                A persistent <code>413</code> requires a smaller operation. A <code>503</code> can mean
                several things. Use the <Link href="/docs/api-reference/error-codes">error code</Link> to
                choose the next step.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
