import Link from "next/link";
import GettingStarted, { Tip } from "@/components/docs/getting-started";
import SetupPreview from "@/components/docs/setup-preview";
import { guides, guideMetadata } from "@/lib/docs/getting-started";

export const metadata = guideMetadata("cluster");

export default function Page() {
  return (
    <GettingStarted
      guide="cluster"
      illustration={<SetupPreview mode="cluster" />}
      sections={[
        {
          id: "new-cluster",
          title: "Name your workspace",
          body: (
            <>
              <p>
                Sign in and open <strong>Your clusters</strong>. Select <strong>New cluster</strong> to open
                the setup form. If you already have a test cluster, you can open it and{" "}
                <Link href={guides.database.href}>connect a database</Link> instead.
              </p>
              <p>
                Replace the example name with <code>notes-demo</code>. The name appears in the cluster list
                and the switcher at the top of your dashboard. You can change it later.
              </p>
              <Tip>
                Use a name that distinguishes your test workspace from production. The name must start with
                a letter or number and contain 2–63 characters. You can also use spaces, hyphens, and
                underscores.
              </Tip>
            </>
          ),
        },
        {
          id: "plan-region",
          title: "Choose a plan and region",
          body: (
            <>
              <p>
                Keep <strong>Developer</strong> selected for this walkthrough. You can review the available
                plans before creating the cluster.
              </p>
              <p>
                Leave <strong>Region</strong> set to <strong>Auto</strong> to use the default location. If
                your account offers a choice, select a region close to your application server.
              </p>
              <p>
                New PollyDB partitions inherit this region. An external database stays in the region where
                its provider hosts it.
              </p>
            </>
          ),
        },
        {
          id: "password",
          title: "Set a cluster password",
          body: (
            <>
              <p>
                Choose a unique password rated <strong>High</strong> or <strong>Very high</strong>.
                Use at least 12 characters with uppercase and lowercase letters, a number and a symbol.
                You can also use a passphrase of at least 20 characters with spaces or punctuation.
                Avoid common passwords and repeated patterns. The limit is 128 bytes.
                Save it in your password manager.
                Pollybase uses this password for control-plane connections and VPC agents.
              </p>
              <p>
                When you connect an external database later, use the credentials from that database’s
                provider. The cluster password serves a different purpose.
              </p>
            </>
          ),
        },
        {
          id: "open-cluster",
          title: "Open your cluster",
          body: (
            <>
              <ol>
                <li>Review the name, plan, and region. You can skip the optional project questions.</li>
                <li>
                  Select <strong>Create cluster</strong>. Once you return to the cluster list, open{" "}
                  <strong>notes-demo</strong>.
                </li>
                <li>
                  Check that the cluster switcher shows <code>notes-demo</code> and look for{" "}
                  <strong>Connect database</strong> in the top bar.
                </li>
              </ol>
              <p>
                An empty workspace is expected at this point. If <strong>Create cluster</strong> stays
                disabled, check whether the region list has loaded and review any message under the region
                field.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
