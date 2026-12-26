import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/framework-scenes";
import { frameworks, frameworkMetadata } from "@/lib/docs/content";
const page = frameworks.find((entry) => entry.id === "svelte")!;
export const metadata = frameworkMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="load" />}
      sections={[
        {
          id: "install",
          title: "Add the adapter",
          body: (
            <>
              <p>
                Start with a SvelteKit application that can run server endpoints. Install the 0.3.0
                SvelteKit and SDK archives together. Adjust the paths relative to your project. The examples
                use Svelte 5 component syntax.
              </p>
              <CodeSample
                language="sh"
                label="Project terminal"
              >{`npm install ../sdk/dist/pollybase-sdk-0.3.0.tgz ../sdk/dist/pollybase-sveltekit-0.3.0.tgz`}</CodeSample>
              <p>
                Set the <Link href="/docs/sdks/configuration#server">server environment variables</Link> for
                your cluster. Use a read key and a test table named <code>demo_notes</code>. The server
                authentication hook should populate <code>event.locals.user</code> from a verified session.
              </p>
            </>
          ),
        },
        {
          id: "server",
          title: "Protect the endpoint",
          body: (
            <>
              <p>
                Use the server export in the endpoint file. The helper passes the SvelteKit event to your
                authorization callback, so it can check the user before requesting any rows.
              </p>
              <CodeSample
                language="js"
                label="src/routes/api/notes/+server.js"
              >{`import { env } from "$env/dynamic/private";
import {
  createClient, createListEndpoint
} from "@pollybase/sveltekit/server";

export async function GET(event) {
  const client = createClient(
    env.POLLYBASE_URL,
    env.POLLYBASE_API_KEY
  );

  return createListEndpoint({
    client,
    table: "demo_notes",
    fields: ["id", "title"],
    authorize: (_, { locals }) => locals.user?.role === "admin"
  })(event);
}`}</CodeSample>
              <Tip>
                This role check is for a shared administration list. If each user has private notes, enforce
                row access on your server before returning results. Hiding a column does not restrict which
                rows a person can see.
              </Tip>
            </>
          ),
        },
        {
          id: "load",
          title: "Load the page",
          body: (
            <>
              <p>
                The universal load helper receives the current request’s fetch function from SvelteKit. It
                uses that function to read <code>/api/notes</code> during both the initial render and later
                navigations.
              </p>
              <CodeSample
                language="js"
                label="src/routes/notes/+page.js"
              >{`import { createLoad } from "@pollybase/sveltekit";

export const load = createLoad("notes");`}</CodeSample>
              <p>
                The helper returns an object with a property named <code>data</code>. SvelteKit passes the
                load result into a page prop also called <code>data</code>. Give the inner value a
                descriptive name in the component.
              </p>
              <CodeSample language="svelte" label="src/routes/notes/+page.svelte">{`<script>
  let { data } = $props();
  let notes = $derived(data.data);
</script>

<h1>Notes</h1>
<ul>
  {#each notes as note (note.id)}
    <li>{note.title ?? "Untitled"}</li>
  {:else}
    <li>No notes yet.</li>
  {/each}
</ul>`}</CodeSample>
            </>
          ),
        },
        {
          id: "verify",
          title: "Check both entry paths",
          body: (
            <>
              <ol>
                <li>
                  As an administrator, open <code>/notes</code> in a new tab. Check the first render
                  contains the expected titles.
                </li>
                <li>
                  Navigate away and return through an internal link. The same list should appear with the
                  same permissions.
                </li>
                <li>
                  Request <code>/api/notes</code> as a signed-out user. Verify the endpoint rejects the
                  request with a 403.
                </li>
              </ol>
              <p>
                A rejected endpoint causes the load promise to reject. Provide a page error boundary or
                handle the failure in your load function. Keep that separate from an empty array, which
                represents a successful read.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
