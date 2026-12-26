import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { Demo } from "@/components/docs/configuration-demo";

import { configurationGuides, guideMetadata } from "@/lib/docs/configuration-tools";
const page = configurationGuides["cluster-settings"];
export const metadata = guideMetadata(page);

export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="identity" />}
      sections={[
        {
          id: "identify",
          title: "Check the cluster first",
          body: (
            <>
              <p>
                Open your cluster and choose the gear in the sidebar. Under{" "}
                <strong>Cluster Settings → General</strong>, compare the name, description and creation date
                with the environment you intend to change. This is especially useful if you keep production
                and staging in separate tabs.
              </p>
              <p>
                Choose <strong>Copy</strong> beside <strong>Cluster ID</strong> to record the permanent
                identifier. If two names look similar, compare their IDs. When configuring a client, use the
                full endpoint shown in <strong>Connect</strong> instead of constructing a URL from the
                display name.
              </p>
            </>
          ),
        },
        {
          id: "rename",
          title: "Rename a test cluster",
          body: (
            <>
              <ol>
                <li>
                  Change <strong>Cluster name</strong> from <code>notes-demo</code> to{" "}
                  <code>notes-staging</code>. Use 2 to 63 characters. Start with a letter or number. Spaces,
                  underscores and hyphens are allowed after the first character.
                </li>
                <li>
                  Write a short description of what belongs here, such as “Staging for the notes app. Sample
                  data only.” Keep passwords and keys out of this field.
                </li>
                <li>
                  Select <strong>Save changes</strong>. Reopen the cluster from the switcher and compare the
                  ID with the one you copied. Use <strong>Cancel</strong> before saving to discard a draft.
                </li>
              </ol>
              <Tip>
                If you use the <Link href="/docs/tools/pollybase-cli">CLI</Link>, choose a lowercase name
                with digits or single hyphens between words. Update saved commands after a rename. An
                unmatched workspace name can start cluster creation.
              </Tip>
            </>
          ),
        },
        {
          id: "pause",
          title: "Pause gateway access",
          body: (
            <>
              <p>
                For a planned maintenance window, stop submitting new work from the app. Select{" "}
                <strong>Pause cluster</strong> and confirm. New gateway operations are blocked while the
                cluster is paused. Direct clients of the provider may still be active.
              </p>
              <Demo scene="gate" />
              <p>
                Pause leaves the databases in place. Check existing jobs and direct connections separately
                before assuming all writes have stopped. To reopen access, select{" "}
                <strong>Resume cluster</strong> and test a small read through the app.
              </p>
            </>
          ),
        },
        {
          id: "scope",
          title: "Find the right setting",
          body: (
            <>
              <p>
                Use <Link href="/docs/configuration/infrastructure">Infrastructure</Link> for compute,
                partitions and pool limits. Use <Link href="/docs/security/network-security">Security</Link>{" "}
                for network rules and <Link href="/docs/security/api-keys">API Keys</Link> for application
                credentials. Account subscriptions live under{" "}
                <Link href="/docs/configuration/plans-and-billing">Billing &amp; Plan</Link>.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
