import Link from "next/link";
import { CoreConcept, Tip } from "@/components/docs/getting-started";
import { conceptMetadata } from "@/lib/docs/concepts";

export const metadata = conceptMetadata("storage");

export default function Page() {
  return (
    <CoreConcept
      topic="storage"
      sections={[
        {
          id: "budget",
          title: "One account allowance",
          body: (
            <>
              <p>
                Imagine your account has 1,000 MB of storage. A private backup uses 100 MB and a partition
                for another project reserves 200 MB. You have 700 MB left to divide between new partitions
                or future backups.
              </p>
              <p>
                Reserve 300 MB for <code>notes</code>. Your account now has{" "}
                <strong>400 MB available</strong>. This is true even when the new partition is empty.
                Pollybase has set those 300 MB aside so notes can grow into them.
              </p>
              <p>
                The slider above uses example numbers. Move it from 300 MB to 500 MB. Available space falls
                from 400 MB to 200 MB. The dark purple section stays the same size because no one added a
                note.
              </p>
            </>
          ),
        },
        {
          id: "usage",
          title: "Two kinds of free space",
          body: (
            <>
              <p>The answer to “How much space do I have left?” depends on what you want to do next.</p>
              <ul>
                <li>
                  <strong>Save more notes.</strong> Look inside the partition. With 80 MB used out of 300
                  MB, you have 220 MB left for notes.
                </li>
                <li>
                  <strong>Create another database.</strong> Look at the account. Subtract 100 MB of backups,
                  200 MB for the other project and 300 MB for notes from 1,000 MB. You have 400 MB left to
                  allocate.
                </li>
              </ul>
              <Tip>
                The 80 MB already lives inside the 300 MB reservation. Subtracting it again from the account
                would count those bytes twice.
              </Tip>
            </>
          ),
        },
        {
          id: "size",
          title: "Pick a starting size",
          body: (
            <>
              <ol>
                <li>
                  Open <strong>Connect database → Pollybase</strong>. Read the plan storage, backup usage
                  and existing allocations. These include other clusters on the same account.
                </li>
                <li>Enter a partition name that describes its purpose. Check the inherited region.</li>
                <li>
                  Choose a size that leaves room for your first data and expected growth. Leave some account
                  capacity free if you plan to create a private backup or another partition.
                </li>
                <li>
                  Select <strong>Create partition</strong>. Check the new entry under{" "}
                  <strong>Databases</strong>.
                </li>
              </ol>
              <p>
                The live slider uses your account’s limits. If another project has just changed its
                allocation, select <strong>Refresh allowance</strong> before deciding how much to reserve.
              </p>
            </>
          ),
        },
        {
          id: "resize",
          title: "Resize an existing partition",
          body: (
            <>
              <p>
                Open <strong>Cluster Settings → Infrastructure</strong>. Under{" "}
                <strong>Disk &amp; pooler</strong>, expand <strong>Storage partitions</strong>. Find the
                partition by name, review current usage and adjust the allocation. Select{" "}
                <strong>Save infrastructure</strong> and check the updated totals.
              </p>
              <p>
                To release 100 MB from a 300 MB partition, reduce its allocation to 200 MB if the displayed
                minimum allows it. With 80 MB stored, you would still have 120 MB of room inside. Leave
                extra room if writes are continuing.
              </p>
              <p>
                Deleting a record can free room inside a partition. The account allocation changes when you
                resize it. Check the remaining capacity before deciding whether you actually need to delete
                anything.
              </p>
            </>
          ),
        },
        {
          id: "scope",
          title: "What the meter measures",
          body: (
            <>
              <p>
                The allocation bar tracks the Pollybase allowance shared by partitions and private backups.
                A PostgreSQL database you connect from another provider uses that provider’s storage. Check
                its own dashboard for disk usage.
              </p>
              <p>
                PostgreSQL also needs space for indexes and a write-ahead log (WAL), which records changes
                for recovery. Server disk usage includes work beyond the documents you save. You cannot
                infer a partition’s share of WAL from the allocation bar.
              </p>
            </>
          ),
        },
        {
          id: "limits",
          title: "When space runs low",
          body: (
            <>
              <p>
                If a write hits a partition limit while account space is available, increase that
                partition’s allocation. If the account has no room, review the allocations across your other
                clusters and check private backup usage. A lightly used test partition may have space you
                can safely release.
              </p>
              <p>
                If the totals still look unexpected, compare the partition name and cluster with the
                destination selected in <Link href="/docs/getting-started/explore-data">Explorer</Link>. A
                similarly named table in another database can be using a different storage allowance.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
