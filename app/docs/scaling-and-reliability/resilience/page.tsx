import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";

import { Demo } from "@/components/docs/operations-demo";

import { scalingGuides, operationsMetadata } from "@/lib/docs/operations";
const page = scalingGuides["resilience"];
export const metadata = operationsMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "fallback",
          title: "If a replica goes offline",
          body: (
            <>
              <p>
                Open <strong>Policies → Availability</strong> and check the affected table. If one replica
                stops responding, an eligible automatic SQL read can try another replica or return to the
                source. Read fallback uses eligible replicas without a separate resilience policy.
              </p>
              <Demo scene="fallback" />
              <p>
                A strong read stays on the source. If that source is unavailable, a strong read can fail
                even while a replica answers other queries. In the app, preserve the user’s draft and
                distinguish a stale result from an empty table.
              </p>
            </>
          ),
        },
        {
          id: "writes",
          title: "Protect writes",
          body: (
            <>
              <p>
                Availability can monitor a public table and initiate recovery after three failed source checks. Enable this explicitly with fresh MFA verification. Source-verified recovery compares both tables before fencing. For eligible Pollybase-hosted databases, the platform manages the infrastructure mapping and fencing automatically. Customers do not need AWS access or resource registration. Outage failover requires explicit acceptance of possible loss of unreplicated writes and waits for confirmed source isolation before promotion. Databases on shared infrastructure are ineligible for instance-level outage fencing. Check the request ID
                and status in <strong>Logs & Alerts</strong>. If you lost the reply to a write, query the
                source by primary key once it is reachable and compare the stored values with the intended
                change.
              </p>
              <p>
                For a sharded table, inspect the number of required copies. One copy means there is no
                mirror for a lost owner. A mirror can protect a read while a write that needs both owners
                still fails.
              </p>
              <Tip>
                For an uncertain write, follow the{" "}
                <Link href="/docs/api-reference/error-codes#service">error recovery steps</Link>. Avoid
                sending the same insert to a second database.
              </Tip>
            </>
          ),
        },
        {
          id: "promotion",
          title: "Plan a change of writer",
          body: (
            <>
              <p>
                Planned promotion is a maintenance operation for one eligible native table. It requires a
                reachable source and exactly one healthy streaming asynchronous replica. If the old source
                is already offline, use your provider’s recovery process.
              </p>
              <ol>
                <li>
                  Take a verified{" "}
                  <Link href="/docs/scaling-and-reliability/backups-and-recovery">backup</Link>. Check the
                  destination’s permissions, constraints, indexes and application dependencies.
                </li>
                <li>
                  Pause all writers, including background jobs. Check the selected table and destination ID.
                  Synchronous standby settings and features such as identity columns or foreign keys can
                  block promotion.
                </li>
                <li>
                  Choose <strong>Promote replica</strong> only when you intend to change the writer. Type
                  the qualified table name and review <strong>Block source writes and promote</strong>.
                </li>
              </ol>
            </>
          ),
        },
        {
          id: "handoff",
          title: "Finish the handoff",
          body: (
            <>
              <p>
                Pollybase compares both tables before blocking ordinary writes to the old source and
                detaching the replica. Wait for <strong>Promoted</strong>. Then point the application at the
                destination ID, verify a read and a controlled write, and resume traffic. Other tables keep
                their existing connections.
              </p>
              <Demo scene="handoff" />
              <p>
                If the operation is interrupted, keep writers paused until you verify the job and both
                tables’ protections. Never enable two writers to get around an uncertain handoff. Rebuild
                replication from the new source separately.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
