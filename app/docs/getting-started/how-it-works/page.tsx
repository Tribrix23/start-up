import Link from "next/link";
import GettingStarted from "@/components/docs/getting-started";
import RequestFlow from "@/components/docs/request-flow";
import { guideMetadata, guides } from "@/lib/docs/getting-started";

export const metadata = guideMetadata("how");

export default function Page() {
  return (
    <GettingStarted
      guide="how"
      illustration={<RequestFlow application />}
      sections={[
        {
          id: "request",
          title: "A request enters the cluster",
          body: (
            <>
              <p>
                Imagine someone opening the note you{" "}
                <Link href={guides.explore.href}>saved in Explorer</Link>. Your application server checks
                whether that person can read it, then requests the row from the cluster endpoint.
              </p>
              <p>
                The Pollybase gateway checks the cluster key’s permissions. Your application is responsible
                for deciding which notes each person can see.
              </p>
            </>
          ),
        },
        {
          id: "destination",
          title: "Finding the right table",
          body: (
            <>
              <p>
                The gateway resolves the requested table and database. If your cluster has one{" "}
                <code>demo_notes</code> table, that name identifies the destination. If two connections have
                a table with the same name, specify the database ID to choose between them.
              </p>
              <p>
                With a single connection and no extra policies, the gateway reads from that database and
                returns the result to your server.
              </p>
            </>
          ),
        },
        {
          id: "policies",
          title: "How policies change routing",
          body: (
            <>
              <p>
                Connecting a second database gives your cluster another destination. Existing records stay
                in place until you configure and deploy a policy that copies or distributes them.
              </p>
              <ul>
                <li>
                  <strong>Replication</strong> keeps a read-only copy of a table. An asynchronous replica
                  can lag behind recent writes. Read from the source when you need to see a change
                  immediately.
                </li>
                <li>
                  <strong>Sharding</strong> distributes rows. Pollybase tracks which database owns each note
                  and uses that mapping to route requests.
                </li>
              </ul>
              <p>
                Use <strong>Topology</strong> to inspect the connections and <strong>Policies</strong> to
                check which tables have been deployed.
              </p>
            </>
          ),
        },
        {
          id: "trace",
          title: "Trace a request",
          body: (
            <>
              <p>
                When a request fails, open <strong>Logs &amp; Alerts</strong> in the same cluster. Narrow
                the time range and search for the request ID. Open the event to compare its route, status,
                and duration with the request from your application.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
