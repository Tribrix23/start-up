import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { Demo } from "@/components/docs/resource-demo";

import { resources, guideMetadata } from "@/lib/docs/resources";
const page = resources["best-practices"];
export const metadata = guideMetadata(page);

export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "separate",
          title: "Separate test data from production",
          body: (
            <>
              <p>
                Use a cluster such as <code>notes-staging</code> for sample notes. Give it its own database
                or PollyDB partition, endpoint and key. Two clusters connected to the same external database
                can still change the same records.
              </p>
              <p>
                Before a rollout, compare the cluster ID, the selected database and one known sample record.
                Use distinct names in the dashboard so a teammate can repeat the check without seeing
                credentials.
              </p>
            </>
          ),
        },
        {
          id: "permissions",
          title: "Give each service a clear job",
          body: (
            <>
              <ul>
                <li>
                  Give a reporting service a <Link href="/docs/security/api-keys">read key</Link>. Keep
                  credentials on the server. Grant write access only to services that need it.
                </li>
                <li>
                  Derive workspace membership and ownership from the signed-in session. Apply those checks
                  before exposing notes to a caller.
                </li>
                <li>
                  Choose the database or collection on the server. Request only the columns needed for each
                  screen and cap the page size.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "edits",
          title: "Protect concurrent edits",
          body: (
            <>
              <p>
                Mina and Leo open the same sharded note at version 3. Leo saves first. If Mina’s client
                blindly replaces the row, her older copy could erase Leo’s work. Keep the original version
                alongside her draft.
              </p>
              <Demo scene="version" />
              <p>
                For a conditional collection write, send the original version in <code>If-Match</code> and a
                unique <code>Idempotency-Key</code> for the operation. Reuse that key only for the same
                retry. On a version conflict, fetch the latest row and show both edits before submitting a
                new change.
              </p>
              <Tip>
                Ordinary PostgreSQL table updates use a primary key and optional filter conditions. See{" "}
                <Link href="/docs/api-reference/insert-update-delete">write preconditions</Link> for the
                differences.
              </Tip>
            </>
          ),
        },
        {
          id: "recovery",
          title: "Rehearse a recovery",
          body: (
            <>
              <ol>
                <li>
                  Identify which data your backup covers. Check the provider’s recovery procedure for
                  external databases.
                </li>
                <li>
                  Restore into an isolated destination. Verify row counts, several known IDs and a
                  relationship such as an item’s category.
                </li>
                <li>
                  Run the application’s read path against the restored data. Record the recovery time and
                  the latest recovered change.
                </li>
              </ol>
              <p>
                Keep the{" "}
                <Link href="/docs/scaling-and-reliability/backups-and-recovery">recovery steps</Link> with
                the migration plan. Decide who can stop the migration and how to verify that normal reads
                have resumed.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
