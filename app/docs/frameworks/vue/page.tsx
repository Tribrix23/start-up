import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/framework-scenes";
import { frameworks, frameworkMetadata } from "@/lib/docs/content";
const page = frameworks.find((entry) => entry.id === "vue")!;
export const metadata = frameworkMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "setup",
          title: "Install the composable",
          body: (
            <>
              <p>
                Use Vue 3.3 or newer in the Vue 3 series. Install the supplied Vue adapter and matching SDK
                in the project containing your Vue app. Change the archive paths if your SDK bundle lives
                elsewhere.
              </p>
              <CodeSample
                language="sh"
                label="Project terminal"
              >{`npm install ../sdk/dist/pollybase-sdk-0.3.0.tgz ../sdk/dist/pollybase-vue-0.3.0.tgz`}</CodeSample>
              <p>
                Make sure your application serves <code>GET /api/notes</code> on the same origin. The
                endpoint should verify the user’s session and return the{" "}
                <Link href="/docs/sdks/overview#response">notes array</Link>. The application client
                includes the browser session automatically.
              </p>
            </>
          ),
        },
        {
          id: "component",
          title: "Load notes on mount",
          body: (
            <>
              <p>
                Call the composable inside the setup block. It exposes refs for the response, the loading
                state and any error. The template unwraps them automatically. Use <code>.value</code> when
                reading the refs from JavaScript.
              </p>
              <CodeSample language="vue" label="Notes.vue">{`<script setup>
import { computed, ref } from "vue";
import { createAppClient, usePollybase } from "@pollybase/vue";

const query = ref("");
const resource = ref("notes");
const { data, loading, error, reload } =
  usePollybase(createAppClient(), resource);

const visible = computed(() => {
  const term = query.value.trim().toLowerCase();
  if (!Array.isArray(data.value)) return [];
  return data.value.filter(note =>
    (note.title ?? "Untitled").toLowerCase().includes(term)
  );
});
</script>

<template>
  <label>Find a note <input v-model="query" /></label>
  <p v-if="loading" role="status">Loading…</p>
  <button v-else-if="error" @click="reload">Retry</button>
  <p v-else-if="!Array.isArray(data)">Unexpected response.</p>
  <p v-else-if="!visible.length">No matching notes.</p>
  <ul v-else>
    <li v-for="note in visible" :key="note.id">
      {{ note.title ?? "Untitled" }}
    </li>
  </ul>
</template>`}</CodeSample>
            </>
          ),
        },
        {
          id: "filter",
          title: "Filter without fetching",
          body: (
            <>
              <p>
                Each keystroke changes the query ref. Vue recomputes the visible list from the notes already
                in memory. In the example below, try both search terms and watch which rows remain.
              </p>
              <Demo scene="filter" />
              <Tip>
                Local filtering only searches the loaded page. If the server returned 25 of 500 notes, a
                title on another page cannot match. For a complete search, add a server route that supports
                a search parameter and enforces the user’s permissions.
              </Tip>
            </>
          ),
        },
        {
          id: "switch",
          title: "Change the resource",
          body: (
            <>
              <p>
                Suppose you introduce a separate <code>/api/archive</code> endpoint with the same response
                shape. Add these buttons inside the template to switch lists. The composable watches the
                resource ref and aborts the previous request when its value changes.
              </p>
              <CodeSample
                language="vue"
                label="Inside the template"
              >{`<button @click="resource = 'notes'">Current</button>
<button @click="resource = 'archive'">Archive</button>`}</CodeSample>
              <p>
                Watch the browser network panel while testing. Typing in the search field should leave the
                request count unchanged. Switching resources should start a request for the new route.
                Selecting Retry should repeat the current read.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
