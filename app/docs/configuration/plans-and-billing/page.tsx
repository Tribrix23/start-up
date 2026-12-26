import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { Demo } from "@/components/docs/configuration-demo";

import { configurationGuides, guideMetadata } from "@/lib/docs/configuration-tools";
const page = configurationGuides["plans-and-billing"];
export const metadata = guideMetadata(page);

export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "account",
          title: "Check your current plan",
          body: (
            <>
              <p>
                Open your account settings and choose <strong>Billing &amp; Plan</strong>. Under{" "}
                <strong>Current plan</strong>, check the subscription name, status and monthly amount.
                Review connected databases, active topologies and team seats against their individual
                limits.
              </p>
              <p>
                Switching clusters changes the workspace you see. Several allowances are shared across the
                account, so an empty cluster can still encounter a limit used by another cluster.
              </p>
            </>
          ),
        },
        {
          id: "compare",
          title: "Match a limit to a setting",
          body: (
            <>
              <p>
                Consider a cluster with two open connections to one provider database. Developer allows up
                to two pooled connections per registered database. Pro allows four. Switch between plans
                below to compare the same workload.
              </p>
              <Demo scene="plans" />
              <p>
                A higher ceiling gives you more choices. Check{" "}
                <Link href="/docs/configuration/connection-pooling">Max pooled connections</Link> to see the
                value actually configured. For a disabled compute card, look for its plan requirement in{" "}
                <Link href="/docs/configuration/infrastructure">Infrastructure</Link>.
              </p>
            </>
          ),
        },
        {
          id: "upgrade",
          title: "Verify a plan change",
          body: (
            <>
              <ol>
                <li>
                  Select <strong>Upgrade plan</strong> to open <Link href="/pricing">pricing</Link>. Compare
                  the specific feature or quota you need with your current plan.
                </li>
                <li>
                  After a confirmed subscription change, reopen <strong>Billing &amp; Plan</strong>. Verify
                  the plan and status on the account that owns the cluster.
                </li>
                <li>
                  Return to the original setting. Check its updated limit before submitting a new value. A
                  compute upgrade request has a separate confirmation step.
                </li>
              </ol>
              <Tip>
                Before moving to a smaller plan, compare your{" "}
                <Link href="/docs/configuration/storage-allocation#frozen">
                  partition allocations and backups
                </Link>{" "}
                with the new allowance. Exceeding it can freeze PollyDB access.
              </Tip>
            </>
          ),
        },
        {
          id: "receipts",
          title: "Review billing records",
          body: (
            <>
              <p>
                Use <strong>Billing details</strong> to update the contact and information for receipts.
                Select <strong>Save</strong> and reopen the page to verify the change.
              </p>
              <p>
                Check <strong>Payment method</strong> for an authorized method and <strong>Invoices</strong>{" "}
                for issued records. If the page reports that payment setup is pending a provider, the method
                has not been added. Saving receipt details alone leaves the subscription unchanged.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
