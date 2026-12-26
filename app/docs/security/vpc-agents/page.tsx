import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";

import { Demo } from "@/components/docs/signal-demo";

import { securityGuides, guideMetadata } from "@/lib/docs/monitoring-security";
const page = securityGuides["vpc-agents"];
export const metadata = guideMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "status",
          title: "What the blueprint creates",
          body: (
            <>
              <p>
                A virtual private cloud (VPC) is a network you control. A database can have a private
                address that only workloads inside that network can reach. An agent is a service intended to
                run inside that boundary.
              </p>
              <Tip>
                <strong>Current availability.</strong> The VPC Agent Bridge blueprint saves the intended
                topology. Selecting it does not install an agent, issue certificates, create a tunnel or
                connect a private database.
              </Tip>
              <p>
                Use the diagram to compare a saved plan with the proposed network path. The second view is
                an architecture example. It does not report a live connection.
              </p>
              <Demo scene="bridge" />
            </>
          ),
        },
        {
          id: "path",
          title: "Read the proposed path",
          body: (
            <>
              <ul>
                <li>
                  <strong>Control plane.</strong> Holds the configuration for the cluster and the intended
                  bridge.
                </li>
                <li>
                  <strong>Customer-hosted agent.</strong> In the proposed design, this service runs inside
                  your private network. Mutual TLS would let both ends of its connection verify each other’s
                  identity.
                </li>
                <li>
                  <strong>Private database.</strong> The database still needs its own hostname, access
                  rules, verified connection and role permissions. Trusting an agent alone would not grant
                  permission to read tables.
                </li>
              </ul>
              <p>
                For example, a database hostname might resolve only inside your company’s network. A
                successful connection from a laptop on a company VPN tells you that the laptop has a route.
                It tells you little about the route available to another service.
              </p>
            </>
          ),
        },
        {
          id: "review",
          title: "Plan a private connection",
          body: (
            <>
              <p>
                Before committing to a design, record the database engine, region, private DNS name and
                network boundary. Identify the team responsible for network policy, certificate renewal and
                database access. Keep passwords and private keys out of the design document.
              </p>
              <p>
                Ask how your deployment will prove that the bridge is running and how a failed connection
                will be reported. Look for evidence of a working transport and an authenticated database
                test before scheduling a migration.
              </p>
            </>
          ),
        },
        {
          id: "today",
          title: "Use a supported connection",
          body: (
            <>
              <p>
                If you have an approved provider endpoint that the deployed connector can reach, use{" "}
                <strong>Connect database</strong> and test it with certificate verification enabled. Confirm
                the saved database appears under <strong>Databases</strong>.
              </p>
              <p>
                For a private-only database with no supported path, keep the network boundary in place. A
                saved blueprint or a{" "}
                <Link href="/docs/security/network-security">cluster allowlist entry</Link> cannot establish
                that route. Leave the workload on its existing connection until a supported path is
                available.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
