import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/api-demo";

import { apiGuides, apiMetadata } from "@/lib/docs/api-reference";
const page = apiGuides["error-codes"];
export const metadata = apiMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "response",
          title: "Read the response",
          body: (
            <>
              <p>
                Start with the HTTP status. For a JSON response, <code>error</code> gives a human-readable
                message and <code>code</code>, when present, gives your program a stable name to check. Some
                routes return a message alone. Handle empty or non-JSON responses as well.
              </p>
              <CodeSample language="json" label="409 · Example response">{`{
  "error": "Choose a databaseId or collectionId for this table name.",
  "code": "AMBIGUOUS_TABLE"
}`}</CodeSample>
              <p>
                In this case, two targets match one name. Use{" "}
                <Link href="/docs/api-reference/database-discovery">database discovery</Link> to choose the
                intended ID. A retry with the same input would fail again.
              </p>
            </>
          ),
        },
        {
          id: "client",
          title: "Fix request errors",
          body: (
            <>
              <ul>
                <li>
                  <strong>400 · INVALID_QUERY</strong> — Check the table name, column spelling, operator and
                  limit. Remove read options from single-row writes.
                </li>
                <li>
                  <strong>400 · INVALID_CURSOR</strong> — Discard the stale cursor and start again with the
                  current query.
                </li>
                <li>
                  <strong>400 · PRIMARY_KEY_REQUIRED</strong> — Inspect the schema. A PostgreSQL update or
                  delete needs one primary key column.
                </li>
                <li>
                  <strong>400 · WRITE_PRECONDITION_REQUIRED</strong> — Read the sharded record and send both{" "}
                  <code>If-Match</code> and <code>Idempotency-Key</code>.
                </li>
                <li>
                  <strong>401 or 403</strong> — Check the{" "}
                  <Link href="/docs/api-reference/authentication">key and scopes</Link>. A missing or
                  expired key differs from a valid key without permission.
                </li>
                <li>
                  <strong>404 · NOT_FOUND</strong> — Check the endpoint, target and row key. A failed write
                  filter can also hide a row from the operation.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "conflict",
          title: "Resolve conflicts",
          body: (
            <>
              <p>
                For <code>409 VERSION_CONFLICT</code>, read the current version and compare it with the
                pending edit. Preserve the user’s draft while they decide what to keep. Send a fresh
                conditional write only after resolving the difference.
              </p>
              <p>
                For <code>409 ROUTING_BUSY</code>, allow a relationship change to finish. For{" "}
                <code>TABLE_NOT_READY</code>, check the collection state before running a global query. For{" "}
                <code>413 QUERY_BUDGET_EXCEEDED</code>, change the query to avoid a full scan.
              </p>
            </>
          ),
        },
        {
          id: "service",
          title: "Handle interruptions",
          body: (
            <>
              <Demo scene="errors" />
              <p>
                For <strong>429</strong>, follow{" "}
                <Link href="/docs/api-reference/rate-limits">the retry policy</Link>. For{" "}
                <strong>503</strong>, check the code before choosing an action.
              </p>
              <ul>
                <li>
                  <code>DISCOVERY_UNAVAILABLE</code> — Retry a read with the known target ID.
                </li>
                <li>
                  <code>SHARD_UNAVAILABLE</code> — A full result could not be verified. Keep the last
                  successful data visible and mark it stale.
                </li>
                <li>
                  <code>QUERY_STAGING_UNAVAILABLE</code> — Check temporary table permissions on the shard
                  connection.
                </li>
                <li>
                  <code>COMMIT_UNKNOWN</code> — Look up the row by key and compare the stored values with
                  the intended change.
                </li>
              </ul>
              <Tip>
                A timeout or lost response can leave a write uncertain even without an error code. Never
                treat a missing response as proof that the operation rolled back.
              </Tip>
            </>
          ),
        },
        {
          id: "diagnostics",
          title: "Capture diagnostics",
          body: (
            <>
              <p>
                For a support report, retain the timestamp, method, route pattern, status and{" "}
                <code>X-Pollybase-Request-ID</code> when available. This helper extracts a small diagnostic
                record from a failed fetch response. It consumes the response body.
              </p>
              <CodeSample
                language="javascript"
                label="JavaScript · Server"
              >{`async function describeFailure(response) {
  const body = await response.json().catch(() => null);
  return {
    status: response.status,
    code: typeof body?.code === "string" ? body.code : null,
    requestId: response.headers.get("x-pollybase-request-id"),
    retryAfter: response.headers.get("retry-after")
  };
}`}</CodeSample>
              <p>
                The JavaScript SDK can supply a fallback code such as <code>SERVICE_UNAVAILABLE</code> for
                HTTP 503. Keep the status too. Exclude authorization headers, row contents and raw request
                bodies from diagnostic reports.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
