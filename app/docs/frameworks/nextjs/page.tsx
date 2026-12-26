import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/framework-scenes";
import { frameworks, frameworkMetadata } from "@/lib/docs/content";
const page = frameworks.find((entry) => entry.id === "nextjs")!;
export const metadata = frameworkMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "before",
          title: "Plan the endpoint",
          body: (
            <>
              <p>
                Use an App Router project with a server-side session check. This example is for a demo
                workspace where every administrator can read every row in <code>demo_notes</code>. The table
                has <code>id</code> and <code>title</code> columns. Use a single unambiguous table name for
                the first run.
              </p>
              <p>
                Install the matching 0.3.0 archives from the supplied SDK bundle. The Next.js server helpers
                are part of the React package. Update the local paths to match your project.
              </p>
              <CodeSample
                language="sh"
                label="Project terminal"
              >{`npm install ../sdk/dist/pollybase-sdk-0.3.0.tgz ../sdk/dist/pollybase-react-0.3.0.tgz`}</CodeSample>
              <p>
                Provide <code>POLLYBASE_URL</code> and <code>POLLYBASE_API_KEY</code> to the server using{" "}
                <Link href="/docs/sdks/configuration">SDK configuration</Link>. A key with{" "}
                <code>gateway:read</code> is enough. Keep both settings out of public client variables.
              </p>
            </>
          ),
        },
        {
          id: "route",
          title: "Create a GET handler",
          body: (
            <>
              <p>
                Put the handler in <code>app/api/notes/route.js</code>. Replace the example{" "}
                <code>auth</code> import with your server’s session reader. It needs to verify the session
                and return a trusted user role.
              </p>
              <CodeSample language="js" label="app/api/notes/route.js">{`import { auth } from "@/auth";
import { createClient, createListHandler } from "@pollybase/react/next";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const client = createClient(
    process.env.POLLYBASE_URL,
    process.env.POLLYBASE_API_KEY
  );

  const list = createListHandler({
    client,
    table: "demo_notes",
    fields: ["id", "title"],
    limit: 25,
    authorize: async () => (await auth())?.user?.role === "admin"
  });

  return list(request);
}`}</CodeSample>
              <Demo scene="boundary" />
              <p>
                Try the two sessions above. The handler checks the role before it selects any data. A
                rejected session gets a 403. An authorized user gets a JSON array. The response carries
                private, no-store cache instructions.
              </p>
            </>
          ),
        },
        {
          id: "fields",
          title: "Control what leaves",
          body: (
            <>
              <p>
                The server fixes the table and the field list. Adding a column later should not expose it to
                the browser. If the cluster has two tables named <code>demo_notes</code>, add a{" "}
                <code>target</code> with the intended database ID in the handler options.
              </p>
              <Tip>
                The field list limits columns. For private notes, enforce row ownership on the server as
                well. The staff example assumes everyone who passes the check can see all selected rows.
              </Tip>
            </>
          ),
        },
        {
          id: "page",
          title: "Show the result",
          body: (
            <>
              <p>
                Use the list from the <Link href="/docs/frameworks/react#component">React guide</Link> in a
                client component. Put the client directive first in that component so it can use the hook.
                Keep the route and server imports in their own file.
              </p>
              <CodeSample language="jsx" label="app/notes/page.jsx">{`"use client";

import Notes from "./Notes";

export default function NotesPage() {
  return <main><h1>Notes</h1><Notes /></main>;
}`}</CodeSample>
              <p>
                Save the list component beside this file as <code>Notes.jsx</code>. Open <code>/notes</code>{" "}
                with an administrator session and inspect the response to <code>/api/notes</code>. Compare
                the returned fields with the example below.
              </p>
              <Demo scene="fields" />
            </>
          ),
        },
      ]}
    />
  );
}
