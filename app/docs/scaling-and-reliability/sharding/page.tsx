import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";

import { Demo } from "@/components/docs/operations-demo";

import { scalingGuides, operationsMetadata } from "@/lib/docs/operations";
const page = scalingGuides["sharding"];
export const metadata = operationsMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="placement" />}
      sections={[
        {
          id: "choice",
          title: "Choose a shard key",
          body: (
            <>
              <p>
                A shard owns a portion of a logical table. Your app addresses the table through Pollybase,
                which uses a routing value to locate each record. For a new managed hash policy, Pollybase
                detects the existing primary key. Applications still provide the actual key when inserting a
                row.
              </p>
              <ul>
                <li>
                  <strong>Hash</strong> distributes keys across the available owners. A small sample can be
                  uneven.
                </li>
                <li>
                  <strong>Range</strong> groups numeric values by boundaries. Choose a non-null integer or
                  numeric column.
                </li>
                <li>
                  <strong>Time</strong> groups rows by a date or timestamp with time zone. A busy current
                  period can concentrate writes on one owner.
                </li>
              </ul>
              <p>
                Choose the routing field before enrollment. A membership change moves data between owners
                and keeps the existing routing rule.
              </p>
            </>
          ),
        },
        {
          id: "setup",
          title: "Prepare the policy",
          body: (
            <>
              <ol>
                <li>
                  Connect at least two independent PostgreSQL databases. A PollyDB member needs ready
                  isolated storage. Two connection names pointing to the same underlying database cannot
                  provide independent shards.
                </li>
                <li>
                  Open <strong>Topology</strong>, connect the databases to a sharding policy and save. Then
                  open <strong>Policies → Sharding → Set up table sharding</strong>.
                </li>
                <li>
                  Choose the database containing the original table and select the source tables. Read each
                  compatibility result. Existing destination tables must be empty and compatible.
                </li>
              </ol>
            </>
          ),
        },
        {
          id: "family",
          title: "Keep related rows together",
          body: (
            <>
              <p>
                Suppose <code>items.category_id</code> references <code>categories.id</code>. A supported
                family places a category and its items on the same owners. Creating another item under
                Design adds to that group. It may leave another database’s count unchanged.
              </p>
              <Demo scene="family" />
              <p>
                Choose the complete family. The parent and child each use one logical table slot. The
                supported pattern has one root and direct children with matching single-column keys. Complex
                relationships, arbitrary triggers or unsupported constraints can block enrollment.
              </p>
              <Tip>
                Use the gateway for consistent reads during a related change. Gateway reads can wait for
                recovery. Direct SQL can see intermediate changes while a move completes.
              </Tip>
            </>
          ),
        },
        {
          id: "copies",
          title: "Choose copies per row",
          body: (
            <>
              <p>
                With two databases and one copy, each record has one owner. An unavailable owner leaves its
                records without a mirror. With two copies on two databases, each database stores every row.
                Each required copy must be available for a successful write.
              </p>
              <p>
                Back up the data and schedule the maintenance window before starting. The migration freezes
                source writes. Tables can appear in Explorer while copying is still underway. Wait for
                verification of every related table before switching the application to the gateway.
              </p>
            </>
          ),
        },
        {
          id: "counts",
          title: "Check shard storage",
          body: (
            <>
              <p>
                In <strong>Policies → Sharding</strong>, select the table by name. Four categories and
                thirteen items are two separate counts. Choose <code>items</code> to see its records.
                Compare <strong>Stored rows</strong> with <strong>Routed records</strong> per database and
                account for mirrors or cleanup in progress.
              </p>
              <p>
                Use <strong>View records</strong> to spot-check a key. For changes to the owner set, follow{" "}
                <Link href="/docs/scaling-and-reliability/rebalancing">Rebalancing</Link>.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
