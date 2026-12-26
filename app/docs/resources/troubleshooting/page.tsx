import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { Demo } from "@/components/docs/resource-demo";

import { resources, guideMetadata } from "@/lib/docs/resources";
const page = resources["troubleshooting"];
export const metadata = guideMetadata(page);

export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="trace" />}
      sections={[
        {
          id: "trace",
          title: "Locate the failing request",
          body: (
            <>
              <p>
                Suppose your notes app can list tables but saving a note fails. Start with the failed write.
                A successful read tells you the gateway was reachable for that operation. It says little
                about write permission or the health of the shard that owns this note.
              </p>
              <ol>
                <li>
                  Record the time and time zone, HTTP method, route, status, error code and request ID when
                  available.
                </li>
                <li>
                  Check the cluster selected in the dashboard. Compare its <strong>Connect</strong> endpoint
                  with the one configured on the application server.
                </li>
                <li>
                  Open <Link href="/docs/monitoring/logs-and-alerts">Logs &amp; Alerts</Link>. Set a time
                  range around the failure, filter for API Gateway and search for the request ID. Open the
                  matching event to inspect the duration.
                </li>
              </ol>
              <p>
                If you find no matching event, check the application server’s logs and endpoint first. A
                request can fail before the gateway records it.
              </p>
            </>
          ),
        },
        {
          id: "access",
          title: "Check access and targeting",
          body: (
            <>
              <ul>
                <li>
                  <strong>401 or 403.</strong> Check the server’s key, its cluster and the required{" "}
                  <Link href="/docs/security/api-keys">scope</Link>. If the same key works from another
                  network, compare the application server’s outbound address with the allowlist.
                </li>
                <li>
                  <strong>Missing table.</strong> Run{" "}
                  <Link href="/docs/api-reference/database-discovery">discovery</Link>. Compare the name and
                  database ID together. A sharded entry can have a collection ID instead.
                </li>
                <li>
                  <strong>423 on PollyDB.</strong> Look for a frozen allocation in Infrastructure. Check
                  managed backup usage and reserved storage across your account.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "delays",
          title: "Separate delays from outages",
          body: (
            <>
              <p>
                For a <strong>429</strong>, inspect the error code and any <code>Retry-After</code> header.
                If requests overlap, slow the polling interval and repeat a single read. Compare its
                duration with the original burst.
              </p>
              <p>
                For a <strong>503</strong> involving a required shard copy, check the table in{" "}
                <strong>Policies → Sharding</strong> and the relevant connections in{" "}
                <strong>Databases</strong>. A verified connection alone cannot establish whether every
                required row copy is available.
              </p>
            </>
          ),
        },
        {
          id: "writes",
          title: "Resolve an uncertain write",
          body: (
            <>
              <p>
                After a timeout or <code>COMMIT_UNKNOWN</code>, read the record by its original key and
                compare its saved values with the intended change. Keep the draft until you know the
                outcome. A second insert with a new ID could create a duplicate.
              </p>
              <Tip>
                For help, share the sanitized request details and a short reproduction using sample data.
                Remove keys, connection strings and private rows. The{" "}
                <Link href="/docs/api-reference/error-codes">error reference</Link> lists recovery steps by
                code.
              </Tip>
            </>
          ),
        },
      ]}
    />
  );
}
