import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/framework-scenes";
import { frameworks, frameworkMetadata } from "@/lib/docs/content";
const page = frameworks.find((entry) => entry.id === "react")!;
export const metadata = frameworkMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="react" />}
      sections={[
        {
          id: "setup",
          title: "Prepare the app",
          body: (
            <>
              <p>
                Start with a React 18 or newer application and an authenticated <code>GET /api/notes</code>{" "}
                route on the same origin. The server reads <code>demo_notes</code> and returns an array with
                an ID and title for each visible note. If you need the server side, follow the{" "}
                <Link href="/docs/frameworks/nextjs">Next.js</Link> or{" "}
                <Link href="/docs/frameworks/django">Django</Link> guide first.
              </p>
              <p>
                Install both supplied archives together. The React adapter expects the 0.3.x SDK. Adjust the
                paths from your application directory to wherever you keep the SDK bundle.
              </p>
              <CodeSample
                language="sh"
                label="Project terminal"
              >{`npm install ../sdk/dist/pollybase-sdk-0.3.0.tgz ../sdk/dist/pollybase-react-0.3.0.tgz`}</CodeSample>
              <Tip>
                Use the application client in the browser. It sends your same-origin session with the
                request. Only your server needs the Pollybase cluster key.
              </Tip>
            </>
          ),
        },
        {
          id: "component",
          title: "Build the list",
          body: (
            <>
              <p>
                Keep one application client outside the component. Pass the resource name <code>notes</code>{" "}
                to the hook. The client adds the <code>/api/</code> prefix and the hook starts a request
                when the component mounts.
              </p>
              <CodeSample
                language="jsx"
                label="Notes.jsx"
              >{`import { createAppClient, usePollybase } from "@pollybase/react";

const api = createAppClient();

export default function Notes() {
  const { data, error, loading, reload } = usePollybase(api, "notes");

  if (loading) return <p role="status">Loading notes…</p>;
  if (error) return <button onClick={reload}>Retry</button>;
  if (!Array.isArray(data)) return <p>Unexpected notes response.</p>;

  return (
    <section aria-label="Notes">
      <button onClick={reload}>Refresh</button>
      {data.length === 0 && <p>No notes yet.</p>}
      <ul>
        {data.map(note => (
          <li key={note.id}>{note.title ?? "Untitled"}</li>
        ))}
      </ul>
    </section>
  );
}`}</CodeSample>
              <p>
                Render <code>&lt;Notes /&gt;</code> inside the signed-in part of your app. Try two notes
                with identical titles. React uses their IDs to keep the rows distinct even when a title
                changes.
              </p>
            </>
          ),
        },
        {
          id: "reload",
          title: "Handle overlapping reads",
          body: (
            <>
              <p>
                The hook watches the client, the resource and a reload counter. Each new request clears the
                old data and error. When the resource changes or the component unmounts, the hook aborts the
                old request and ignores its eventual result.
              </p>
              <Demo scene="cancel" />
              <p>
                If you construct a new client during each render, the hook sees a different dependency,
                starts another request and updates state again. A stable client breaks that loop. If your
                app changes accounts, unmount the previous account’s list before showing the next one.
              </p>
            </>
          ),
        },
        {
          id: "states",
          title: "Test the screen",
          body: (
            <>
              <ol>
                <li>
                  Use the <Link href="/docs/sdks/overview#response">sample array</Link>. Confirm a missing
                  title displays as Untitled.
                </li>
                <li>Return an empty array. The user should still be able to refresh.</li>
                <li>
                  In a test session, reject a request and restore access. Check that Retry loads the list
                  again.
                </li>
              </ol>
              <p>
                If the request succeeds but the screen reports an unexpected response, inspect the JSON
                structure. An endpoint returning a paginated object needs a component that reads its rows
                property.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
