import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/signal-demo";

import { securityGuides, guideMetadata } from "@/lib/docs/monitoring-security";
const page = securityGuides["access-control"];
export const metadata = guideMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "layers",
          title: "Identify the caller",
          body: (
            <>
              <p>
                There are three separate decisions in a typical notes app. The dashboard checks which
                Pollybase account owns a cluster. Your app checks which user owns a note. The gateway checks
                whether the service key can perform the requested operation on that cluster.
              </p>
              <p>
                Suppose Mina signs in and requests a change to note 42. Your server has a valid write key.
                That key cannot tell whether note 42 belongs to Mina or to a different user.
              </p>
              <Demo scene="permission" />
            </>
          ),
        },
        {
          id: "enforce",
          title: "Authorize each edit",
          body: (
            <>
              <ol>
                <li>
                  Read the signed-in user from a verified application session. Take the note ID and allowed
                  edits from the request. Ignore any client claim about who owns the note.
                </li>
                <li>
                  Resolve the current user’s workspace and permissions on the server. If the app cannot
                  establish access, stop before sending the change.
                </li>
                <li>
                  Constrain the write to the permitted row. For an ordinary PostgreSQL table with an owner
                  column, include the expected owner as a write filter so the ownership check still applies
                  when the update runs.
                </li>
              </ol>
              <p>
                Here the application uses a table called <code>team_notes</code> with text IDs and an{" "}
                <code>owner_id</code> column. The server supplied the owner value and selected the database.
                The browser supplied only the note ID and the new title.
              </p>
              <CodeSample language="json" label="Example server request · POST /v1/table/update">{`{
  "table": "team_notes",
  "databaseId": "11111111-1111-4111-8111-111111111111",
  "key": "42",
  "filters": [
    { "column": "owner_id", "op": "eq", "value": "mina" }
  ],
  "row": { "title": "Approved outline" }
}`}</CodeSample>
              <p>
                If the row no longer matches, handle the failed condition without dropping the filter. A
                sharded update also needs the{" "}
                <Link href="/docs/api-reference/insert-update-delete#sharded">
                  collection write preconditions
                </Link>
                .
              </p>
            </>
          ),
        },
        {
          id: "test",
          title: "Check both outcomes",
          body: (
            <>
              <p>
                In a test environment, use two accounts and a separate note for each. Confirm that each user
                can read and edit their own note, that the other note stays inaccessible, and that a
                signed-out request cannot modify either. Repeat the check for list, export and delete
                actions.
              </p>
              <Tip>
                Hiding an Edit button helps people understand the UI. Enforce the same permission on the
                server for every request. The{" "}
                <a href="https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html">
                  OWASP authorization guide
                </a>{" "}
                covers these checks.
              </Tip>
            </>
          ),
        },
        {
          id: "denied",
          title: "Diagnose denied access",
          body: (
            <>
              <p>
                First determine which service rejected the request. A dashboard sign-in problem involves the
                account session. An application denial involves your own access rules. For a gateway 403,
                compare the <Link href="/docs/security/api-keys">cluster key scopes</Link> and{" "}
                <Link href="/docs/security/network-security">network allowlist</Link> with the actual
                caller.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
