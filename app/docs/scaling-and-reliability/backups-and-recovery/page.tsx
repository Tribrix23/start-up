import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";

import { Demo } from "@/components/docs/operations-demo";

import { scalingGuides, operationsMetadata } from "@/lib/docs/operations";
const page = scalingGuides["backups-and-recovery"];
export const metadata = operationsMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "scope",
          title: "Choose a recovery point",
          body: (
            <>
              <p>
                Open <strong>Migrations → Backups &amp; Recovery</strong> before a risky change. Decide
                which tables you would need to restore together. Write down a few known IDs and the values
                you expect to recover.
              </p>
              <p>
                A table snapshot captures supported data and schema at one point in time. A replica can
                follow an accidental deletion, while an earlier backup can still contain the row. Keep a
                separate provider recovery plan if you need database-wide or point-in-time recovery.
              </p>
            </>
          ),
        },
        {
          id: "storage",
          title: "Choose storage",
          body: (
            <>
              <ul>
                <li>
                  <strong>Pollybase managed</strong> uses the account’s available private storage. Existing
                  PollyDB allocations reserve capacity, so check the remaining space and available backup
                  slots.
                </li>
                <li>
                  <strong>Your own provider</strong> stores encrypted data in a private schema on a separate
                  connected PostgreSQL database. Choose an independent connection and account for provider
                  storage charges. Keep that connection available for restores.
                </li>
              </ul>
              <p>
                Backup slots and stored bytes are separate limits. A small snapshot can still fill the last
                available slot. A ready backup stays retained until you remove it.
              </p>
            </>
          ),
        },
        {
          id: "create",
          title: "Create a snapshot",
          body: (
            <>
              <ol>
                <li>
                  Select <strong>Create backup</strong>. Use a recognizable name, such as{" "}
                  <code>notes_before_import</code>, then select the source.
                </li>
                <li>
                  Choose the storage destination and inspect the eligible tables. For policy-managed data,
                  use the policy option when offered and review the related tables it includes.
                </li>
                <li>
                  Read the exclusions and confirm the selection. Wait for a ready backup and compare its
                  table list and row counts with your expectations.
                </li>
              </ol>
              <Tip>
                Record secondary indexes, grants and advanced dependencies separately. A successful table
                snapshot does not recreate every database setting or application permission.
              </Tip>
            </>
          ),
        },
        {
          id: "restore",
          title: "Restore a separate copy",
          body: (
            <>
              <p>
                Choose the retained backup and start a restore. For PostgreSQL, choose a destination and a
                new schema such as <code>notes_recovery_01</code>. Use lowercase letters, numbers and
                underscores. The name must be unused. For a compatible PollyDB partition restore, choose an
                empty partition with enough allocated capacity.
              </p>
              <Demo scene="restore" />
              <p>
                Follow <strong>Restore history</strong> until verification succeeds. If the connection
                drops, inspect the job before starting another restore. Leave an unfinished recovery schema
                untouched while the worker verifies it.
              </p>
            </>
          ),
        },
        {
          id: "validate",
          title: "Check recovered data",
          body: (
            <>
              <p>
                Open the recovery destination in{" "}
                <Link href="/docs/data-management/data-workspace">Explorer</Link> and select the new schema.
                Compare several IDs and titles against your notes, verify row counts and test the
                relationships your app depends on. Check access with the intended application role.
              </p>
              <p>
                The live tables and routing remain in place. Decide which rows to recover or plan a separate
                cutover. Keep the snapshot and original data until you have confirmed the result.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
