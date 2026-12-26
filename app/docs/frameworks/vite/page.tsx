import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/framework-scenes";
import { frameworks, frameworkMetadata } from "@/lib/docs/content";
const page = frameworks.find((entry) => entry.id === "vite")!;
export const metadata = frameworkMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "start",
          title: "Choose a client",
          body: (
            <>
              <p>
                Vite builds the browser application. Your backend still needs to authenticate users and read
                the database. Start with a project using plain JavaScript and a working{" "}
                <code>GET /api/notes</code> endpoint. The{" "}
                <Link href="/docs/frameworks/django">Django example</Link> is one way to serve it.
              </p>
              <p>
                Use the browser entry point in the standalone package. This example needs no React or Vue
                adapter.
              </p>
              <CodeSample
                language="sh"
                label="Project terminal"
              >{`npm install @pollybase/sdk@0.4.0`}</CodeSample>
              <Tip>
                Keep the cluster key on your backend. Vite exposes variables prefixed with{" "}
                <code>VITE_</code> to browser code. Treat those values as public.
              </Tip>
            </>
          ),
        },
        {
          id: "proxy",
          title: "Forward local requests",
          body: (
            <>
              <p>
                Suppose Vite runs on port 5173 and your backend runs locally on port 8000. Merge this server
                setting into your existing configuration. Restart the development server after editing it.
              </p>
              <CodeSample language="js" label="vite.config.js">{`import { defineConfig } from "vite";

export default defineConfig({
  server: {
    proxy: {
      "/api": { target: "http://127.0.0.1:8000" }
    }
  }
});`}</CodeSample>
              <p>
                The path stays intact. A browser request to <code>/api/notes</code> reaches the backend at
                the same path. If you use cookie sessions, sign in through the same application origin and
                check the backend accepts your development host.
              </p>
            </>
          ),
        },
        {
          id: "view",
          title: "Mount the view",
          body: (
            <>
              <p>
                Add an empty <code>&lt;ul id=&quot;notes&quot;&gt;&lt;/ul&gt;</code> to the page and call
                this function from your entry module. Use text content so note titles are rendered as plain
                text.
              </p>
              <CodeSample
                language="js"
                label="notes.js"
              >{`import { createAppClient } from "@pollybase/sdk/client";

const api = createAppClient();

export function mountNotes(list) {
  const controller = new AbortController();
  const { signal } = controller;

  function row(text) {
    const li = document.createElement("li");
    li.textContent = text;
    return li;
  }

  list.replaceChildren(row("Loading…"));
  api.get("notes", { signal }).then(notes => {
    if (signal.aborted) return;
    if (!Array.isArray(notes)) throw new Error("Expected notes");
    list.replaceChildren(...notes.map(n => row(n.title ?? "Untitled")));
    if (!notes.length) list.append(row("No notes yet."));
  }).catch(() => {
    if (!signal.aborted) list.replaceChildren(row("Could not load notes."));
  });

  return () => controller.abort();
}`}</CodeSample>
              <CodeSample language="js" label="main.js">{`import { mountNotes } from "./notes.js";

const dispose = mountNotes(document.querySelector("#notes"));
if (import.meta.hot) import.meta.hot.dispose(dispose);`}</CodeSample>
              <p>
                Call <code>dispose()</code> when your app removes the view. The hot module cleanup handles
                development edits. An application with its own client router should also run cleanup when
                the user navigates away.
              </p>
            </>
          ),
        },
        {
          id: "deploy",
          title: "Check production routing",
          body: (
            <>
              <p>
                The development proxy stops when the development server stops. Configure the production host
                to forward <code>/api</code> to the application server before applying any fallback that
                serves the app’s HTML.
              </p>
              <Demo scene="proxy" />
              <p>
                If your request reports success but the JSON parser fails, inspect the content type. An HTML
                page often means the fallback handled the API path. Check both the signed-in response and
                the signed-out status before shipping.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
