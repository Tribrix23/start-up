import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";

import { Demo } from "@/components/docs/operations-demo";

import { dataGuides, operationsMetadata } from "@/lib/docs/operations";
const page = dataGuides["migrations"];
export const metadata = operationsMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="migration" />}
      sections={[
        {
          id: "kind",
          title: "Choose what to copy",
          body: (
            <>
              <p>
                Open <strong>Migrations → Plan migration</strong>. Decide whether you want a new copy of an
                ordinary PostgreSQL table or the current logical records of a sharded table. The difference
                matters when a record has several physical copies.
              </p>
              <ul>
                <li>
                  <strong>Ordinary tables.</strong> Select the source databases and public tables to copy.
                  Check the inspection results for unsupported schema features.
                </li>
                <li>
                  <strong>Managed tables.</strong> Select the owning sharding policy with all its members.
                  This lets the worker identify each committed record once. Run ordinary tables in a
                  separate job.
                </li>
              </ul>
              <p>
                If you only need to change the databases that own a live shard, use{" "}
                <Link href="/docs/scaling-and-reliability/rebalancing">Rebalancing</Link> instead. Before a
                data copy, confirm your account has migration capacity and take a backup.
              </p>
            </>
          ),
        },
        {
          id: "mapping",
          title: "Map destinations",
          body: (
            <>
              <p>
                For ordinary tables, combine sources into a separate destination or map each source to its
                own destination outside the source set. Check keys before combining. If two independent
                tables both use ID 42, the copy cannot choose which record to keep.
              </p>
              <p>
                For managed data, choose an independent PostgreSQL database or another active policy with
                separate members and matching enrolled tables. When copying to a database, the planner can
                include referenced table structures. Select the referenced tables explicitly if you also
                need their rows.
              </p>
              <Tip>
                For <code>items</code> referencing <code>categories</code>, check that the destination will
                contain the actual category records. Creating an empty parent table alone cannot satisfy the
                references.
              </Tip>
            </>
          ),
        },
        {
          id: "review",
          title: "Review and start",
          body: (
            <>
              <ol>
                <li>
                  Review the source, destination, columns and any constraints that need attention. Treat
                  estimates as planning numbers. A physical count may include mirrors.
                </li>
                <li>
                  Pause writers across the selected sources. For a policy migration, pause writes on both
                  sides. Separate servers can take their snapshots at different times.
                </li>
                <li>
                  Read the review, confirm the plan and choose <strong>Start verified copy</strong>. Follow
                  the job in migration history. If the plan changed during review, inspect it again.
                </li>
              </ol>
            </>
          ),
        },
        {
          id: "verify",
          title: "Verify before cutover",
          body: (
            <>
              <p>
                For an ordinary copy, the worker compares counts and content before publishing each
                destination table. If a later table fails, earlier verified tables remain. Check the failure
                and choose <strong>Retry unfinished tables</strong> after fixing the cause.
              </p>
              <p>
                Open the destination in{" "}
                <Link href="/docs/data-management/data-workspace">Data Workspace</Link>. Check
                representative IDs, parent relationships and the application role’s access. Review indexes
                and permissions separately. Wait for the whole job to finish before changing the database ID
                your app uses.
              </p>
              <p>
                The source remains in place and application routing stays unchanged. A copy does not follow
                later source writes. Keep writers paused through the switch or plan how to reconcile any new
                changes.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
