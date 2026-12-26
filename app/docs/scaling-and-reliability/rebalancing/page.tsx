import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";

import { Demo } from "@/components/docs/operations-demo";

import { scalingGuides, operationsMetadata } from "@/lib/docs/operations";
const page = scalingGuides["rebalancing"];
export const metadata = operationsMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="move" />}
      sections={[
        {
          id: "when",
          title: "Decide what to move",
          body: (
            <>
              <p>
                Rebalancing changes the members or copy placement of an existing sharded table. Use it when
                adding capacity or retiring a connection. For an independent copy that your app will switch
                to later, choose <Link href="/docs/data-management/migrations">Migrations</Link>.
              </p>
              <p>
                A bucket is a group of routing values that move together. Suppose one bucket contains three
                records and another contains thirty. Moving one bucket to each database can produce very
                different row counts. Check actual storage and request load alongside bucket counts.
              </p>
            </>
          ),
        },
        {
          id: "prepare",
          title: "Prepare the change",
          body: (
            <>
              <ol>
                <li>
                  Check the table’s current status in <strong>Policies → Sharding</strong>. Record the
                  logical count, copies per record, database names and a few sample keys.
                </li>
                <li>
                  Connect the new database and include it in the intended policy in{" "}
                  <strong>Topology</strong>. Keep old connections available through verification and
                  cleanup.
                </li>
                <li>
                  Check free space on the receiving databases. During a move, old and new copies can exist
                  at the same time. Choose enough distinct members for every required copy.
                </li>
              </ol>
              <Tip>
                A related family moves as a group. Schedule maintenance for the cluster. Related reads and
                writes can pause until verification finishes, and other requests in the cluster may also be
                affected.
              </Tip>
            </>
          ),
        },
        {
          id: "apply",
          title: "Apply membership changes",
          body: (
            <>
              <p>
                Open <strong>Manage shards</strong> and confirm the table selector. Under{" "}
                <strong>Shard databases</strong>, choose the intended members and review the copy count.
                Choose <strong>Apply changes</strong> after checking the full list.
              </p>
              <p>
                For ordinary shard moves, the existing owners serve reads while the worker copies and
                verifies records on the receiving side. Ownership changes only after verification. Public
                cleanup and removal of private recovery history can finish later.
              </p>
            </>
          ),
        },
        {
          id: "check",
          title: "Verify counts and keys",
          body: (
            <>
              <p>
                Refresh <strong>Shard storage</strong> for the selected table. During a transfer, stored
                rows can include copies waiting for cleanup. Compare logical record counts with your
                starting point, allowing for application writes during the move.
              </p>
              <p>
                Read a few known keys through the gateway. For a related family, check both the parent and
                its children. Wait for maintenance and cleanup to finish before another membership change or
                retiring an old connection.
              </p>
              <p>
                If transfers keep retrying, check the receiving database’s availability, capacity and
                permissions. Preserve the old owners and recovery data while you investigate.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
