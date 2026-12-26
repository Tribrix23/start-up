import Link from "next/link";
import { CoreConcept, Tip } from "@/components/docs/getting-started";
import { conceptMetadata } from "@/lib/docs/concepts";

export const metadata = conceptMetadata("topology");

export default function Page() {
  return (
    <CoreConcept
      topic="topology"
      sections={[
        {
          id: "read",
          title: "Reading the map",
          body: (
            <>
              <p>
                Picture a notes app with a dashboard that counts notes each morning. The app writes to{" "}
                <code>main</code>. You want the dashboard to read a copy on <code>report</code>. Start by
                finding the two database cards in <strong>Topology</strong>.
              </p>
              <ul>
                <li>
                  A <strong>database card</strong> represents a connection. Its provider and region help you
                  identify it when names are similar.
                </li>
                <li>
                  A <strong>policy card</strong> describes the relationship between the connected databases.
                  Give it a name that explains its purpose, such as <code>daily-reports</code>.
                </li>
                <li>
                  A <strong>link</strong> puts a database in that policy. A line alone says nothing about
                  which tables have finished copying.
                </li>
              </ul>
              <p>
                Move a card to make the map easier to read. Its position has no effect on the region where
                data lives. Use <strong>Fit view</strong> to bring an off-screen card back into view.
              </p>
            </>
          ),
        },
        {
          id: "direction",
          title: "Which way does data go?",
          body: (
            <>
              <p>
                For replication, read the diagram from source to target. In our example, <code>main</code>{" "}
                supplies the data and <code>report</code> receives it. If you swap them, you change which
                database must contain the original table.
              </p>
              <p>
                Sharding links work differently. Every connected database is a member that can hold part of
                the table. When you start a migration you choose the database that already has the rows. The
                placement of a card on the left or right does not make it the permanent owner of all new
                writes.
              </p>
            </>
          ),
        },
        {
          id: "configure",
          title: "Build a relationship",
          body: (
            <>
              <ol>
                <li>
                  Check that both <Link href="/docs/core-concepts/databases">database connections</Link>{" "}
                  appear in the same cluster. For this example, use two test databases eligible for
                  replication.
                </li>
                <li>
                  Select <strong>Add policies</strong> and open the new card. Name it{" "}
                  <code>daily-reports</code> and choose <strong>Replication</strong>.
                </li>
                <li>
                  Choose <code>main</code> as the source and <code>report</code> as the target. You can also
                  use the circles on the cards to link them. Check the assigned roles in the configuration
                  before saving.
                </li>
                <li>
                  Review the replication mode and select <strong>Save policy</strong>. Wait for the saved
                  status before leaving Topology.
                </li>
              </ol>
              <Tip>
                Use the Draft, Saved and Deployed controls above. The target stays empty through the first
                two stages. It only gains a table once there is a successful copy.
              </Tip>
            </>
          ),
        },
        {
          id: "deployment",
          title: "From map to data",
          body: (
            <>
              <p>
                Open <strong>Policies → Replication</strong> and find <code>daily-reports</code>. Check the
                source and target again. Select <strong>Replicate a table</strong>, choose an eligible
                source table and review the destination. For this example, choose only <code>notes</code>.
              </p>
              <p>
                After deployment, check the status of the target and the last successful refresh. Verify a
                known note on the target before pointing the report at it. A different table on{" "}
                <code>main</code> stays outside this deployment.
              </p>
              <p>
                <strong>Routing overrides take effect when saved.</strong> Review them before saving a
                change to a live cluster. There is no separate copy step for a routing rule.
              </p>
            </>
          ),
        },
        {
          id: "troubleshoot",
          title: "When the map looks right",
          body: (
            <>
              <p>
                If a line is present but a destination has no data, look for the first incomplete step. An
                unsaved link still needs configuration. A saved replication policy with zero tables still
                needs a deployment. A deployed table with an unsuccessful refresh needs a check of the
                target status.
              </p>
              <p>
                If the action is unavailable, read the eligibility message in{" "}
                <Link href="/docs/core-concepts/policies">Policies</Link>. The provider combination, plan,
                mode and table can all matter. Redrawing the same links keeps those conditions unchanged.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
