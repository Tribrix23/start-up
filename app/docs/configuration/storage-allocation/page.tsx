import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { Demo } from "@/components/docs/configuration-demo";

import { configurationGuides, guideMetadata } from "@/lib/docs/configuration-tools";
const page = configurationGuides["storage-allocation"];
export const metadata = guideMetadata(page);

export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "read",
          title: "Read the storage bar",
          body: (
            <>
              <p>
                Open <strong>Cluster Settings → Infrastructure → Disk &amp; pooler</strong>. Each colored
                partition reserves part of the account’s PollyDB allowance. The bar also includes managed
                backups and the space left for new allocations across your clusters.
              </p>
              <p>
                Imagine an account with 1,500 MB. Two partitions reserve 1,200 MB together and managed
                backups occupy 100 MB. That leaves 200 MB available to allocate. Documents already sit
                inside their partitions, so counting them again would understate the remaining space.
              </p>
            </>
          ),
        },
        {
          id: "compare",
          title: "Find room to grow",
          body: (
            <>
              <p>
                Expand <strong>Storage partitions</strong> and select a partition by name.{" "}
                <strong>Stored</strong> shows how much data it holds.{" "}
                <strong>Available in partition</strong> shows how much more it can hold before it needs a
                larger allocation.
              </p>
              <p>
                Notes holds 300 MB in a 700 MB partition. Orders holds 420 MB in a 500 MB partition. Move
                200 MB of unused capacity from Notes to Orders and watch the lighter part of each bar
                change.
              </p>
              <Demo scene="allocation" />
            </>
          ),
        },
        {
          id: "resize",
          title: "Resize both partitions",
          body: (
            <>
              <ol>
                <li>
                  Confirm the names and current sizes. This list can include partitions belonging to other
                  clusters you own.
                </li>
                <li>
                  Set <strong>Partition size</strong> for Notes to 500 MB. Keep a margin above the displayed
                  minimum so new writes have room while you work.
                </li>
                <li>
                  Set Orders to 700 MB. Select <strong>Save infrastructure</strong>. The dashboard submits
                  reductions before increases.
                </li>
                <li>
                  Reopen both partitions. Verify their sizes and check that the account still has 200 MB
                  available.
                </li>
              </ol>
              <Tip>
                Each resize is saved separately. If a later change fails, reload the panel and check which
                sizes were saved before retrying.
              </Tip>
            </>
          ),
        },
        {
          id: "frozen",
          title: "Recover a frozen allocation",
          body: (
            <>
              <p>
                A lower allowance can leave allocations plus backups above the account limit. PollyDB
                retains the data but can block reads, writes and managed SQL with HTTP 423. External
                database connections remain separate.
              </p>
              <p>
                Reduce unused allocations or restore sufficient{" "}
                <Link href="/docs/configuration/plans-and-billing">plan capacity</Link>. Check the bar again
                and verify a small read. Review{" "}
                <Link href="/docs/scaling-and-reliability/backups-and-recovery">recovery needs</Link> before
                removing any backup.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
