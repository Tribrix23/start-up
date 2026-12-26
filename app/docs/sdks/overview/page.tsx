import Link from "next/link";
import { Tip } from "@/components/docs/getting-started";
import { SdkGuide, CodeSample } from "@/components/docs/sdk-guide";
import { sdkMetadata } from "@/lib/docs/sdks";
export const metadata = sdkMetadata("overview");
export default function Page() {
  return (
    <SdkGuide
      topic="overview"
      examples={[
        {
          label: "Mobile app",
          steps: [
            ["app", "Phone"],
            ["server", "App server"],
            ["table", "Pollybase"],
          ],
          result: "GET /api/notes",
          caption:
            "The phone sends a session token to your app server. The server checks the user’s access and uses its own cluster key to read notes.",
        },
        {
          label: "Server job",
          steps: [
            ["clock", "Daily task"],
            ["code", "Server SDK"],
            ["table", "Pollybase"],
          ],
          result: "db.tables()",
          caption:
            "A scheduled task runs on your server. It can use a read key to check which tables are available without opening a mobile session.",
        },
        {
          label: "Signed out",
          steps: [
            ["app", "Phone"],
            ["verify", "Check user"],
            ["alert", "Sign in"],
          ],
          result: "401 · Session needed",
          caption:
            "Your server stops the request before any database call. The app can ask the user to sign in again.",
        },
      ]}
      sections={[
        {
          id: "choice",
          title: "Choose a library",
          body: (
            <>
              <p>
                An SDK is a set of functions you can call from your program. To choose one, start with the
                part of the app you are building. A notes app might use two libraries, one to load data on a
                phone and one to read the database on a server.
              </p>
              <ul>
                <li>
                  <Link href="/docs/sdks/javascript-typescript">JavaScript &amp; TypeScript</Link> runs on
                  Node.js for cluster discovery, table operations and typed queries. The package also
                  includes a separate client for application routes.
                </li>
                <li>
                  <Link href="/docs/sdks/python">Python</Link> includes a synchronous gateway client and a
                  Django helper for protected list views.
                </li>
                <li>
                  <Link href="/docs/sdks/kotlin">Kotlin</Link> for Android,{" "}
                  <Link href="/docs/sdks/swift">Swift</Link> for Apple apps and{" "}
                  <Link href="/docs/sdks/dart">Dart</Link> for native Flutter apps talk to your application
                  API.
                </li>
              </ul>
              <p>
                If you only want to inspect a database, you can{" "}
                <Link href="/docs/getting-started/explore-data">open Explorer</Link> without installing a
                library.
              </p>
            </>
          ),
        },
        {
          id: "request",
          title: "Follow a request",
          body: (
            <>
              <p>
                Imagine Jamie opens the notes screen. The mobile library knows the address of your app and
                how to get Jamie’s current session token. The phone asks for <code>GET /api/notes</code>.
              </p>
              <ol>
                <li>
                  <strong>Your server identifies Jamie.</strong> It validates the session and checks which
                  workspace Jamie can read.
                </li>
                <li>
                  <strong>Your route chooses the data.</strong> It selects the database, table, permitted
                  rows and fields. A caller should never be able to change the workspace by editing the
                  request.
                </li>
                <li>
                  <strong>The server SDK contacts Pollybase.</strong> The gateway checks the cluster key and
                  routes the request to the table.
                </li>
                <li>
                  <strong>Your server returns JSON.</strong> The phone receives the fields it needs to draw
                  the list.
                </li>
              </ol>
              <Tip>
                The cluster key proves that a server can use the cluster. Your application still decides
                whether Jamie can read a particular note.
              </Tip>
            </>
          ),
        },
        {
          id: "response",
          title: "Agree on a response",
          body: (
            <>
              <p>
                The mobile examples in this section expect your server to return an array. Each entry has a
                string ID and a title that can be a string or null. Here is a small response you can use as
                a test fixture.
              </p>
              <CodeSample language="json" label="GET /api/notes">{`[
  { "id": "n1", "title": "Buy tea" },
  { "id": "n2", "title": null }
]`}</CodeSample>
              <p>
                Use <code>[]</code> when no notes match. That lets the app distinguish an empty list from a
                request that failed. If your route wraps the array in an object with a cursor, change the
                mobile decoder to read that object first.
              </p>
              <p>
                <code>/api/notes</code> is an example route you build in your application. Creating a table
                alone does not register this route. You can call a table <code>demo_notes</code> and still
                expose it as <code>notes</code> to the app.
              </p>
            </>
          ),
        },
        {
          id: "first-read",
          title: "Plan your first read",
          body: (
            <>
              <p>
                Start with a test cluster and one note you can recognize. Use a read-only key and run the
                server example first. Confirm that you can find the table and read its title. Then test the
                application route once with a valid session and once without one.
              </p>
              <p>
                Finally, connect the mobile library. If the server can read the row but the phone cannot
                display it, compare the response with the JSON above. Most issues at this point involve the
                application address, the user session or the shape of the response.
              </p>
              <p>
                Continue to <Link href="/docs/sdks/installation">Installation</Link> for the packages and
                runtime requirements.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
