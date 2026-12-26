import s from "@/components/docs/resource-guide.module.css";
import Link from "next/link";
import { GuidePage } from "@/components/docs/getting-started";
import { Demo } from "@/components/docs/resource-demo";

import { resources, guideMetadata } from "@/lib/docs/resources";
const page = resources["faq"];
export const metadata = guideMetadata(page);

export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "setup",
          title: "Getting connected",
          body: (
            <>
              <div className={s.questions}>
                <details open>
                  <summary>Do I have to move my databases?</summary>
                  <p>
                    You can connect a supported database where it already runs. Its data stays with the
                    provider. A later operation such as a migration, sharding deployment or replication can
                    move or copy data. Review the selected tables before you deploy.
                  </p>
                </details>
                <details>
                  <summary>Can I start without an external provider?</summary>
                  <p>
                    Yes. Start with <Link href="/docs/core-concepts/pollydb">PollyDB</Link> and allocate
                    space from the storage on your account. For a first project, follow the{" "}
                    <Link href="/docs/getting-started/explore-data">notes walkthrough</Link>.
                  </p>
                </details>
                <details>
                  <summary>Where do I find my cluster endpoint?</summary>
                  <p>
                    Open the cluster and choose <strong>Connect</strong>. Copy the displayed endpoint,
                    including its path. The JavaScript SDK adds the API version when it makes a request.
                    Keep <code>/v1</code> off the end of the SDK base URL.
                  </p>
                </details>
                <details>
                  <summary>Does a verified connection mean my table is ready?</summary>
                  <p>
                    Verification checks the connection. A table deployment has its own progress and checks.
                    In <strong>Policies</strong>, select the table and review its state before sending
                    application traffic.
                  </p>
                </details>
              </div>
            </>
          ),
        },
        {
          id: "policies",
          title: "Sharding and replication",
          body: (
            <>
              <div className={s.questions}>
                <details>
                  <summary>What happens when I draw a link in Topology?</summary>
                  <p>
                    A link associates a database with a policy. For sharding or replication, open{" "}
                    <strong>Policies</strong>, select an eligible table and review the deployment. The
                    diagram alone cannot tell you how many rows have moved.
                  </p>
                </details>
                <details>
                  <summary>Can the same two databases shard and replicate?</summary>
                  <p>
                    Yes, for different eligible tables and within the account’s topology allowance. For
                    example, you might shard items and replicate a separate reference table. Keep the
                    sharded tables out of the replication selection.
                  </p>
                </details>
                <details>
                  <summary>Why is Replicate a table disabled?</summary>
                  <p>
                    Check the source and target providers, mode and remaining topology allowance. Developer
                    supports same-provider asynchronous replication. Supabase to PollyDB is cross-provider
                    and requires Pro or higher. PollyDB uses asynchronous snapshots. Check{" "}
                    <Link href="/docs/scaling-and-reliability/replication#eligibility">
                      replication eligibility
                    </Link>{" "}
                    before changing plans.
                  </p>
                </details>
                <details>
                  <summary>Why do I see four categories but thirteen items?</summary>
                  <p>
                    Shard storage reports the selected logical table. Select <code>public.items</code> to
                    inspect item counts. Several items can share a category. With extra copies, physical
                    storage counts can also exceed the logical row count.
                  </p>
                </details>
              </div>
              <Demo scene="placement" />
            </>
          ),
        },
        {
          id: "operations",
          title: "Applications and operations",
          body: (
            <>
              <div className={s.questions}>
                <details>
                  <summary>Can a web or mobile app hold the cluster key?</summary>
                  <p>
                    Keep it on your server. Have the application authenticate the user, check their access
                    and request only permitted data. The{" "}
                    <Link href="/docs/security/access-control">access control example</Link> follows one
                    edit through these checks.
                  </p>
                </details>
                <details>
                  <summary>Why does a nearly empty partition use my allowance?</summary>
                  <p>
                    The full partition size reserves capacity even before you fill it. Compare stored data
                    with free space inside each partition and check managed backups in{" "}
                    <Link href="/docs/configuration/storage-allocation">Storage allocation</Link>.
                  </p>
                </details>
                <details>
                  <summary>Does a VPC blueprint start an agent?</summary>
                  <p>
                    Saving the blueprint describes the intended private connection. It does not install an
                    agent or establish a tunnel. See the{" "}
                    <Link href="/docs/security/vpc-agents">VPC agent guide</Link> for the components
                    involved.
                  </p>
                </details>
                <details>
                  <summary>Should I repeat a write after a timeout?</summary>
                  <p>
                    Check the row by its original key first. The gateway may have completed the change
                    before the response was lost. Follow the{" "}
                    <Link href="/docs/resources/troubleshooting#writes">uncertain write checklist</Link>{" "}
                    before trying again.
                  </p>
                </details>
              </div>
            </>
          ),
        },
      ]}
    />
  );
}
