import Link from "next/link";
import { CoreConcept, Tip } from "@/components/docs/getting-started";
import { conceptMetadata } from "@/lib/docs/concepts";

export const metadata = conceptMetadata("clusters");

export default function Page() {
  return (
    <CoreConcept
      topic="clusters"
      sections={[
        {
          id: "workspace",
          title: "What a cluster holds",
          body: (
            <>
              <p>
                Imagine you are building a notes app. You start with a single database called{" "}
                <code>notes</code>. Later, you add a task list backed by a second database called{" "}
                <code>tasks</code>. Both belong to the same project, so you can manage them in one cluster
                called <code>notes-demo</code>.
              </p>
              <p>Three parts work together when you open a note.</p>
              <ul>
                <li>
                  The <strong>cluster endpoint</strong> is the address your application calls.
                </li>
                <li>
                  A <strong>connection</strong> tells Pollybase how to reach the database that holds the
                  note.
                </li>
                <li>
                  The <strong>gateway</strong> checks access, finds the requested table and applies any
                  routing rules before it sends the request.
                </li>
              </ul>
              <p>
                Switch between Notes and Tasks in the diagram. The first part of the trip stays the same.
                Only the destination changes. Adding a connection gives the gateway another destination. It
                leaves your existing rows in place.
              </p>
            </>
          ),
        },
        {
          id: "boundaries",
          title: "One cluster or two?",
          body: (
            <>
              <p>
                Group databases that serve the same application and should share a set of access rules. For
                example, keep the notes database and a reporting database together if you want to set up a
                policy between them.
              </p>
              <p>
                Use separate clusters when a mix-up would matter. A development app can point at{" "}
                <code>notes-dev</code> while customers use <code>notes-prod</code>. Give each environment
                its own endpoint, key and underlying database.
              </p>
              <Tip>
                Check the database each connection points to. If you connect both clusters to the same
                production database with write access, a change from development can still affect customers.
              </Tip>
            </>
          ),
        },
        {
          id: "region",
          title: "Choosing a region",
          body: (
            <>
              <p>
                Pick a region with the request path in mind. If your application server and PostgreSQL
                database are close together, a gateway far away can add travel time to every query. A
                request that needs several database calls can feel that delay more than once.
              </p>
              <p>
                A new PollyDB partition inherits the cluster region. A database you connect from another
                provider stays in the region you chose with that provider. Check both locations when you
                investigate a slow request.
              </p>
            </>
          ),
        },
        {
          id: "access",
          title: "Addresses and keys",
          body: (
            <>
              <p>
                Open the cluster and use <strong>Connect</strong> to find its endpoint. Copy the full
                address. The generated identifier lets the address stay the same if you rename the cluster.
              </p>
              <p>
                Your application server also needs a key from <strong>Cluster Settings → API Keys</strong>.
                Choose the smallest set of permissions the server needs. A service that only lists notes can
                use read access. A service that edits notes needs write access too.
              </p>
              <p>
                Keep the key on the server. The database credentials belong to the saved connection. Your
                app can call the gateway without sending those credentials to every browser.
              </p>
            </>
          ),
        },
        {
          id: "walkthrough",
          title: "Check your setup",
          body: (
            <>
              <ol>
                <li>
                  Open the cluster switcher and confirm that you are in <code>notes-demo</code>. If you need
                  a workspace, follow{" "}
                  <Link href="/docs/getting-started/create-cluster">Create your first cluster</Link>.
                </li>
                <li>
                  Open <strong>Databases</strong>. Check the connection name and verification status. If the
                  list is empty,{" "}
                  <Link href="/docs/getting-started/connect-database">connect a database</Link>.
                </li>
                <li>
                  In <strong>Data Workspace → Explorer</strong>, select that database and open a table you
                  recognize. Check the Database column beside the rows.
                </li>
                <li>
                  Open <strong>Topology</strong>. You should see the connection even if you have never
                  created a policy.
                </li>
              </ol>
              <p>
                If Explorer shows the expected rows but your application cannot read them, compare the app’s
                endpoint and key with this cluster. Then check the database ID and schema in the request.
                You can narrow down the problem without recreating the cluster.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
