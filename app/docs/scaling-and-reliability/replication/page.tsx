import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";

import { Demo } from "@/components/docs/operations-demo";

import { scalingGuides, operationsMetadata } from "@/lib/docs/operations";
const page = scalingGuides["replication"];
export const metadata = operationsMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "method",
          title: "Choose the copy method",
          body: (
            <>
              <p>
                Use replication when a reporting database needs a read-only copy of a source table. Your app
                continues to write to the source. The way changes arrive depends on the connections in the
                policy.
              </p>
              <Demo scene="replication" />
              <ul>
                <li>
                  <strong>Native PostgreSQL.</strong> On supported external PostgreSQL connections, the
                  destination copies the existing rows and then applies inserts, updates and deletes
                  continuously. Check provider support for logical replication, direct TLS connections and
                  the required database permissions.
                </li>
                <li>
                  <strong>PollyDB snapshots.</strong> When a PollyDB connection participates, isolation must
                  be ready. The policy uses asynchronous snapshots. Each destination refreshes
                  independently, about once a minute. A failed refresh can leave an older copy visible. The
                  current limit is 10,000 rows and 8 MiB of PostgreSQL COPY data per table.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "eligibility",
          title: "Check eligibility",
          body: (
            <>
              <p>
                Developer includes asynchronous replication within the same provider. Cross-provider
                replication, such as Supabase to PollyDB, requires Pro or higher. Synchronous mode requires
                an eligible paid plan and compatible native connections. A plan change cannot make PollyDB
                snapshots synchronous.
              </p>
              <p>
                Check the account’s remaining active topology allowance too. Sharding and replication share
                this budget. The same connections may participate in both policies for different eligible
                tables. Choose a standalone source table outside the sharding deployment.
              </p>
            </>
          ),
        },
        {
          id: "deploy",
          title: "Deploy a table",
          body: (
            <>
              <ol>
                <li>
                  In <strong>Topology</strong>, add a replication policy. Choose the source that receives
                  writes, select the read-only targets, set the mode and save.
                </li>
                <li>
                  Open <strong>Policies → Replication</strong>. Choose <strong>Replicate a table</strong>{" "}
                  and inspect the source list. Resolve any table-specific blockers.
                </li>
                <li>
                  Use a new or empty compatible destination table. Review the read-only confirmation. Native
                  replication also requires authorization to store publisher credentials on the destination
                  servers.
                </li>
                <li>
                  Choose <strong>Start replication</strong>. Check every destination through initial
                  synchronization. Saving the policy alone leaves the table undeployed.
                </li>
              </ol>
            </>
          ),
        },
        {
          id: "lag",
          title: "Check freshness",
          body: (
            <>
              <p>
                For snapshots, compare the last successful refresh with the time of a known source edit. For
                native replication, check streaming status and the write-ahead log (WAL) backlog. Backlog
                measures retained change data in bytes. It does not tell you exactly how many seconds a
                particular row is behind.
              </p>
              <p>
                For a checkout confirmation or a freshly edited note, use a{" "}
                <Link href="/docs/scaling-and-reliability/routing">strong source read</Link>. For a report,
                decide how old the copy can be before you show a stale-data warning.
              </p>
            </>
          ),
        },
        {
          id: "operations",
          title: "Pause or stop",
          body: (
            <>
              <p>
                Pausing native replication can retain WAL on the publisher. Monitor disk usage during the
                pause. If the required WAL is lost, a fresh empty replica may be necessary. Stopping removes
                managed replication objects and guards while retaining copied rows after cleanup.
              </p>
              <Tip>
                For native synchronous mode, wait for verified publisher and follower configuration. A
                required destination going offline can block commits. Review{" "}
                <Link href="/docs/scaling-and-reliability/resilience">Resilience</Link> before relying on
                this mode.
              </Tip>
            </>
          ),
        },
      ]}
    />
  );
}
