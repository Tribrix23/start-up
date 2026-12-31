import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { Demo } from "@/components/docs/configuration-demo";

import { configurationGuides, guideMetadata } from "@/lib/docs/configuration-tools";
const page = configurationGuides["infrastructure"];
export const metadata = guideMetadata(page);

export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "active",
          title: "Read the active limits",
          body: (
            <>
              <p>
                Open <strong>Cluster Settings → Infrastructure</strong>. In <strong>Gateway compute</strong>
                , look for the active badge and the card marked <strong>Current</strong>. These identify the
                capacity serving this cluster.
              </p>
              <ul>
                <li>
                  <strong>Simultaneous data requests</strong> tells you how many operations the cluster can
                  run at once across gateways.
                </li>
                <li>
                  <strong>Queue time</strong> bounds how long work can wait for a slot. That wait consumes
                  part of the overall request deadline.
                </li>
                <li>
                  <strong>Scan limits</strong> bound the rows and bytes a sharded operation can examine. A
                  small result can still require a large scan.
                </li>
              </ul>
              <p>
                For example, if you know a note’s record key, try looking it up directly before increasing
                capacity to support a filter across every shard.
              </p>
            </>
          ),
        },
        {
          id: "tiers",
          title: "Compare available tiers",
          body: (
            <>
              <p>
                Your account plan controls which tiers you can request. A disabled card names the required
                plan. Shared upgrades have monthly estimates in USD. Dedicated estimates use 730 hours.
                The account estimate includes the subscription, selected gateway and other active gateways.
                It applies one monthly compute credit of $5 on Pro, $12 on Business Basic or $50 on Business Pro,
                up to the optional compute cost. Storage, transfer and taxes are excluded. Saving a request does not start billing.
              </p>
              <Demo scene="compute" />
              <p>
                Starter Edge is available on Developer. A Pro account can also request Shared Micro, Shared
                Small, Shared Medium or Dedicated Standard. Check the card in your own cluster for eligibility before
                planning a change.
              </p>
            </>
          ),
        },
        {
          id: "request",
          title: "Request or cancel a change",
          body: (
            <>
              <ol>
                <li>
                  Select an eligible tier and review its memory and compute targets. Use{" "}
                  <strong>Reset</strong> to discard edits before submitting.
                </li>
                <li>
                  Choose <strong>Save infrastructure</strong>. A <strong>Requested</strong> badge records a
                  pending request. Pricing and deployment still need confirmation.
                </li>
                <li>
                  Reopen the panel to check the active badge. To withdraw a pending request while Starter
                  Edge is current, reselect Starter Edge and save again.
                </li>
              </ol>
              <Tip>
                Keep using the current limits in load tests until the active tier changes. A pending request
                leaves the running capacity unchanged.
              </Tip>
            </>
          ),
        },
        {
          id: "diagnose",
          title: "Decide what to adjust",
          body: (
            <>
              <p>
                For frequent waits, compare{" "}
                <Link href="/docs/monitoring/query-performance">request timings</Link> with{" "}
                <Link href="/docs/configuration/connection-pooling">pool reservations</Link>. For a full
                partition, review{" "}
                <Link href="/docs/configuration/storage-allocation">storage allocation</Link>. For a
                regional issue, check <strong>Edge routing &amp; failover</strong> for provisioned regions.
                A provider’s location alone does not establish a gateway there.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
