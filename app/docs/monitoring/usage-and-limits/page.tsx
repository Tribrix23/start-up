import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";

import { Demo } from "@/components/docs/signal-demo";

import { monitoringGuides, guideMetadata } from "@/lib/docs/monitoring-security";
const page = monitoringGuides["usage-and-limits"];
export const metadata = guideMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "storage",
          title: "Read the storage bar",
          body: (
            <>
              <p>
                Open <strong>Cluster Settings → Infrastructure → Disk &amp; pooler</strong>. The allocation
                bar shows how much of the account allowance is committed. Expand{" "}
                <strong>Storage partitions</strong> to see which allocations contribute to the total.
              </p>
              <Demo scene="allocation" />
              <p>
                A partition reserves its allocated size even when it contains only a few notes. Managed
                backups also use the account allowance. A new partition in a different cluster can reduce
                the space available here.
              </p>
              <p>
                For example, an account with 1,500 MB, a 600 MB partition and 100 MB of managed backups has
                800 MB available. Adding 200 MB to the partition leaves 600 MB available. The stored
                documents can stay the same size throughout.
              </p>
            </>
          ),
        },
        {
          id: "usage",
          title: "Check database activity",
          body: (
            <>
              <p>
                Open <strong>Monitoring → Usage</strong> for the latest database readings. Compare
                connections, database size, inserts, updates, deletes and cache hits for the selected
                period. Check the sample time before treating the value as current.
              </p>
              <p>
                The size of a connected PostgreSQL database and the provider’s provisioned disk are
                different quantities. Check the provider’s own dashboard for physical headroom. For PollyDB
                allocations and managed backup storage, use the account view above.
              </p>
            </>
          ),
        },
        {
          id: "busy",
          title: "Recognize a busy cluster",
          body: (
            <>
              <p>
                Concurrency counts active work at a moment in time. Starter Edge allows five simultaneous requests per Developer cluster,
                seven on Pro and nine on Business or Enterprise. The example shows the last two slots
                while all other slots are occupied.
              </p>
              <Demo scene="slots" />
              <p>
                If all slots remain occupied through the roughly 1.5-second queue budget, admission can
                return <code>429</code>. For a safe read, honor <code>Retry-After</code> when present.
                Review overlapping polling and slow operations if this happens repeatedly.
              </p>
            </>
          ),
        },
        {
          id: "resource",
          title: "Find the relevant limit",
          body: (
            <>
              <ul>
                <li>
                  <strong>Cannot allocate storage.</strong> Check reservations across clusters and retained
                  backups before requesting more space.
                </li>
                <li>
                  <strong>Cannot create a backup.</strong> Check both available bytes and the number of
                  retained backup slots. A small file still occupies a slot.
                </li>
                <li>
                  <strong>Cannot add a sharded table.</strong> Check the account’s logical table allowance.
                  An enrolled parent and child use two slots even if they share owners.
                </li>
                <li>
                  <strong>Requests wait or fail.</strong> Review the active compute tier and{" "}
                  <Link href="/docs/api-reference/rate-limits">retry guidance</Link>. Connection pool size
                  alone does not determine how many requests may run.
                </li>
              </ul>
              <Tip>
                Keep a verified recovery copy before changing a retention plan. Deleting a backup to free a
                slot permanently removes that recovery point.
              </Tip>
            </>
          ),
        },
      ]}
    />
  );
}
