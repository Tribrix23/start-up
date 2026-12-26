import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";

import { Demo } from "@/components/docs/signal-demo";

import { securityGuides, guideMetadata } from "@/lib/docs/monitoring-security";
const page = securityGuides["network-security"];
export const metadata = guideMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="network" />}
      sections={[
        {
          id: "boundary",
          title: "Identify the source IP",
          body: (
            <>
              <p>
                The cluster allowlist checks the address of the client calling Pollybase. If a browser sends
                an edit to your application server and that server calls the gateway, the address that
                matters is normally your server’s public outbound address.
              </p>
              <p>
                Check the outbound addresses for each deployed region, scheduled job and worker with your
                hosting provider. A developer’s laptop may take a different path. If your platform uses
                changing addresses, arrange predictable egress before restricting the cluster.
              </p>
            </>
          ),
        },
        {
          id: "add",
          title: "Add a CIDR rule",
          body: (
            <>
              <p>
                A CIDR block describes a range of addresses. For a single IPv4 address use a{" "}
                <code>/32</code> suffix. The example <code>192.0.2.18/32</code> stands for one documentation
                address. Substitute the actual approved address for your service.
              </p>
              <ol>
                <li>
                  Open <strong>Cluster Settings → Security</strong>. Review the existing allowlist and keep
                  an owner session available while testing.
                </li>
                <li>
                  Choose <strong>Add CIDR rule</strong>. Enter the approved block and a description such as{" "}
                  <code>Notes API · production</code>. Check the scope and confirm.
                </li>
                <li>
                  Add any other required service addresses and make a read from each deployed environment.
                  Coordinate the first change because restrictions take effect as soon as the first rule is
                  saved.
                </li>
              </ol>
              <Tip>
                With no rules, authenticated clients can connect from any network. The first rule limits
                them to listed networks. Removing the last rule reopens network access to all authenticated
                callers.
              </Tip>
            </>
          ),
        },
        {
          id: "test",
          title: "Verify the path",
          body: (
            <>
              <p>
                Use a valid <Link href="/docs/security/api-keys">read key</Link> and the intended cluster
                endpoint. Check an expected caller first. A successful read confirms that the key, cluster
                state and source network allowed that call.
              </p>
              <p>
                A 403 can indicate a missing scope or an address outside the allowlist. If the service
                cannot establish the client address through a trusted proxy, a configured allowlist denies
                the request. Check the deployment’s proxy configuration and the outbound address before
                changing permissions.
              </p>
            </>
          ),
        },
        {
          id: "separate",
          title: "Check the other connection",
          body: (
            <>
              <p>
                The database provider has its own network rules for traffic arriving from Pollybase.
                Allowing your app into the gateway does not grant the gateway a path into a private subnet.
                See <Link href="/docs/security/vpc-agents">VPC agents</Link> for the private network design.
              </p>
              <p>
                If a rule blocks the intended caller, the signed-in cluster owner can return to Settings to
                correct it. Add the verified replacement address and test it before retiring the old rule.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
