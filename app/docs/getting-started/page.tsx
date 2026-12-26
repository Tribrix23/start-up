import Link from "next/link";
import GettingStarted from "@/components/docs/getting-started";
import RequestFlow from "@/components/docs/request-flow";
import { guides, guideMetadata } from "@/lib/docs/getting-started";

export const metadata = guideMetadata("overview");

export default function Page() {
  return (
    <GettingStarted
      guide="overview"
      illustration={<RequestFlow />}
      sections={[
        {
          id: "the-workspace",
          title: "What is a cluster?",
          body: (
            <>
              <p>
                A cluster groups the database connections for one project. For example, a notes app can
                start with one database. If you add another later, you can see both in the same dashboard.
              </p>
              <p>
                Each database stores its own records. Adding a connection lets you browse the data where it
                lives. Copying or distributing tables is a separate decision.
              </p>
            </>
          ),
        },
        {
          id: "before-you-start",
          title: "What you’ll need",
          body: (
            <>
              <p>
                Sign in to Pollybase. You can work through these guides in your browser without installing
                anything.
              </p>
              <ul>
                <li>
                  <strong>Starting fresh?</strong> Use PollyDB, the built-in storage option. You’ll need
                  some available storage on your plan.
                </li>
                <li>
                  <strong>Bringing a database?</strong> Have the connection details for a test PostgreSQL
                  database ready. The notes example requires permission to create a table and insert rows.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "choose-a-guide",
          title: "Choose a guide",
          body: (
            <>
              <p>Start wherever you are in the setup process. Each guide uses the same notes project.</p>
              <ul>
                <li>
                  <Link href={guides.cluster.href}>Create your first cluster</Link> to set up a workspace
                  for your project.
                </li>
                <li>
                  <Link href={guides.database.href}>Connect a database</Link> to choose storage and confirm
                  it’s ready.
                </li>
                <li>
                  <Link href={guides.explore.href}>Explore your data</Link> to create a notes table and save
                  a record.
                </li>
                <li>
                  <Link href={guides.how.href}>How Pollybase works</Link> explains what happens when your
                  app requests that record.
                </li>
              </ul>
            </>
          ),
        },
      ]}
    />
  );
}
