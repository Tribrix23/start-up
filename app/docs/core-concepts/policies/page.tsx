import Link from "next/link";
import { CoreConcept, Tip } from "@/components/docs/getting-started";
import { conceptMetadata } from "@/lib/docs/concepts";

export const metadata = conceptMetadata("policies");

export default function Page() {
  return (
    <CoreConcept
      topic="policies"
      sections={[
        {
          id: "choose",
          title: "Start with the problem",
          body: (
            <>
              <p>
                Take a table with four notes named A, B, C and D. You have two databases. Should each
                database hold two notes or all four? The answer depends on what you want the second database
                to do.
              </p>
              <ul>
                <li>
                  <Link href="/docs/scaling-and-reliability/sharding">Sharding</Link> distributes rows across databases. Use it when you want
                  different databases to own different parts of a table.
                </li>
                <li>
                  <Link href="/docs/scaling-and-reliability/replication">Replication</Link> keeps a copy on a target. Use it when another workload needs
                  to read the same table.
                </li>
                <li>
                  <Link href="/docs/scaling-and-reliability/routing">Routing</Link> controls where eligible requests go. Use it to choose among
                  destinations that can already serve the data.
                </li>
                <li>
                  <Link href="/docs/scaling-and-reliability/resilience">Resilience</Link> helps you review fallback and promotion options when a source
                  has problems.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "sharding",
          title: "Sharding a table",
          body: (
            <>
              <p>
                Choose Sharding in the illustration. A and C land together, while B and D go to the other
                database. Each note appears once because the example uses one copy per row. An actual
                distribution can be uneven.
              </p>
              <p>
                Think about what happens when you open a category and its notes together. For a supported
                related-table migration, Pollybase places a parent and its children on the same shard. If
                the Design category has ten notes and Travel has one, keeping each family together can leave
                one database with more rows.
              </p>
              <p>
                In <strong>Policies → Sharding</strong>, choose the database that already contains the
                table. Review the related tables, compatibility checks and copies per row before starting.
                Wait for verification to finish before sending application traffic through the gateway.
              </p>
              <Tip>
                With one copy per row, a second shard holds other rows. If the owner of note A becomes
                unavailable, the other shard may have no copy of A to serve.
              </Tip>
            </>
          ),
        },
        {
          id: "replication",
          title: "Replication and delay",
          body: (
            <>
              <p>
                Switch to Replication. Once the refresh succeeds, each database holds A through D. There are
                four logical notes and eight stored rows across the two tables. Counting both copies as new
                notes would double your total.
              </p>
              <p>
                Now change the title of A on the source. An asynchronous target can still show the old title
                until its next successful refresh. Use the source for a screen that must show the latest
                edit immediately. A daily report may be fine with the previous snapshot.
              </p>
              <p>
                Check the target’s refresh status independently. If one target falls behind, a successful
                refresh on another target tells you only about that other copy.
              </p>
            </>
          ),
        },
        {
          id: "overlap",
          title: "Sharing databases",
          body: (
            <>
              <p>
                You can use the same pair of eligible databases for different tables. For example, you might
                shard <code>notes</code> and replicate a separate <code>countries</code> lookup table. Check
                each table’s eligibility and the plan requirements for the provider pair.
              </p>
              <p>
                Keep an already sharded table out of a separate table replication job. One shard may contain
                only part of the logical table. Copying that shard on its own would produce an incomplete
                result. For redundancy, review the copy options available in the sharding policy.
              </p>
            </>
          ),
        },
        {
          id: "routing",
          title: "Routing and fallback",
          body: (
            <>
              <p>
                A routing rule can influence which eligible database handles a read. It cannot fill an empty
                destination with missing rows. Check the deployed table and its freshness before you save an
                override in <Link href="/docs/core-concepts/topology">Topology</Link>.
              </p>
              <p>
                Read fallback and promotion solve different problems. Fallback allows a read to use an
                available destination when eligible. Promotion changes which database serves as the source.
                Existing resilience links remain compatible. The Availability tab combines read routing, opt-in automatic recovery, and planned promotion. Review the destination in{" "}
                <strong>Policies → Availability</strong> and confirm the table explicitly. Automatic recovery redirects gateway table traffic only after source fencing and safe replica detachment. Direct database clients must reconnect to the destination.
              </p>
            </>
          ),
        },
        {
          id: "catalog",
          title: "Choose a policy for a store catalog",
          body: (
            <>
              <p>
                Imagine a catalog with 6,000 products. A reporting job needs every product, while
                the checkout must see price changes immediately. Replicate the catalog for reporting
                and keep checkout reads on the source. Sharding the catalog by product ID would split
                the rows and leave a report that reads just one shard incomplete.
              </p>
              <p>
                For an isolated <Link href="/docs/core-concepts/pollydb">PollyDB partition</Link>,
                first check the table size. Snapshot replication has two limits per table, 10,000 rows
                and 8 MiB of PostgreSQL COPY data. A 6,000-row catalog with 9 MiB of data exceeds the
                second limit. A snapshot can also miss changes made since capture. Routing and
                Resilience links require external connections.
              </p>
            </>
          ),
        },
        {
          id: "verify",
          title: "Check the result",
          body: (
            <>
              <ol>
                <li>
                  Open the policy and choose the exact table. Counts for <code>categories</code> tell you
                  how many categories exist, even if <code>notes</code> has thousands of rows.
                </li>
                <li>
                  For sharding, compare routed records with the stored rows per database. Extra copies and
                  rows awaiting cleanup during a move can make physical counts higher.
                </li>
                <li>
                  For replication, compare a known row on the source with the target after a successful
                  refresh. Check when the refresh finished relative to your edit.
                </li>
              </ol>
            </>
          ),
        },
      ]}
    />
  );
}
