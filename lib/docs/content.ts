export const frameworks = [
  { id: "react", sdk: "@pollybase/react", guide: "Use createAppClient once and pass it to usePollybase(client, \"items\") in a component. Serve /api/items from an authenticated application server.", name: "React", example: "sdk/react/Items.jsx", group: "Web" },
  { id: "nextjs", sdk: "@pollybase/react/next", guide: "Use the same React package. Put the server example in app/api/items/route.js, connect your auth module and set POLLYBASE_URL and POLLYBASE_API_KEY on the server.", name: "Next.js", example: "sdk/nextjs/route.js", group: "Web" },
  { id: "vue", sdk: "@pollybase/vue", guide: "Use usePollybase(createAppClient(), \"items\") in setup. Connect /api/items to an authenticated application server.", name: "Vue", example: "sdk/vue/Items.vue", group: "Web" },
  { id: "vite", sdk: "@pollybase/sdk/client", guide: "Use createAppClient().get(\"items\") with an authenticated same-origin /api/items route. Keep secrets out of VITE_ variables.", name: "Vite", example: "sdk/vite/items.js", group: "Web" },
  { id: "svelte", sdk: "@pollybase/sveltekit", guide: "Use the /server export in src/routes/api/items/+server.js. Set POLLYBASE_URL and POLLYBASE_API_KEY privately and populate locals.user from a verified session. Use createLoad(\"items\") on the page.", name: "SvelteKit", example: "sdk/svelte/+server.js", group: "Web" },
  { id: "kotlin", sdk: "Pollybase · Android", guide: "Add sdk/kotlin as an Android library module. Run Pollybase.get(\"items\") on a background thread.", name: "Kotlin", example: "sdk/kotlin/Items.kt", group: "Mobile" },
  { id: "expo", sdk: "@pollybase/react", guide: "Use the same package as React web. Pass your HTTPS app origin and a getToken callback to createAppClient. Use the client with usePollybase.", name: "Expo React Native", example: "sdk/expo/items.js", group: "Mobile" },
  { id: "flutter", sdk: "pollybase · Dart", guide: "Add sdk/flutter as a local path dependency in pubspec.yaml. Import package:pollybase/pollybase.dart and call client.get(\"items\").", name: "Flutter", example: "sdk/flutter/items.dart", group: "Mobile" },
  { id: "swift", sdk: "Pollybase · Swift", guide: "Add sdk/swift in Xcode as a local Swift package. Create a PollybaseClient and decode the response into your Decodable item model.", name: "iOS Swift", example: "sdk/swift/Items.swift", group: "Mobile" },
  { id: "django", sdk: "pollybase-django", guide: "Install sdk/django with pip. Supply POLLYBASE_URL and POLLYBASE_API_KEY on your server and register the staff-only list_view at /api/items.", name: "Django", example: "sdk/django/views.py", group: "Backend" },
] as const;

export const coreGuides = [
  { id: "topology", title: "Cluster Topology", description: "Connect databases and configure routing.", paragraphs: ["Register databases with Connect database, then link them in Topology. Use Policies to deploy table sharding or replication.", "Automatic routing prefers eligible replicas for single-table reads. Strong reads stay on the source. Table promotion requires explicit confirmation."] },
  { id: "authentication", title: "Authentication & Tokens", description: "Create scoped cluster keys.", paragraphs: ["Open Cluster Settings → API Keys and create a key with only the permissions your server needs. Keep the key on your server.", "Authenticate users in your application and authorize each operation before calling Pollybase. Never forward arbitrary user-supplied queries or expose cluster keys to browsers or mobile apps."] },
  { id: "api", title: "Table API and JavaScript SDK", description: "Discover, read and insert rows through a cluster endpoint.", paragraphs: ["Create a cluster key with gateway:read for discovery and reads. Add gateway:write only for inserts. Set POLLYBASE_URL and POLLYBASE_API_KEY on your server.", "From the project root, run npm install ./sdk/javascript in your consuming server project using the correct relative path. Import createClient from @pollybase/sdk and call db.tables() to see routable names.", "GET /v1/tables lists tables. POST /v1/select reads a table and POST /v1/insert adds one row. When names overlap, pass databaseId or collectionId to db.from()."] },
] as const;

export const agentSnippet = "Help me connect my application server to Pollybase. Use the Pollybase JavaScript SDK supplied with this project. Read POLLYBASE_URL and POLLYBASE_API_KEY from server-only environment variables, then discover available databases and tables. Ask me which data to use before adding an authenticated application route. Keep cluster keys out of browser and mobile code, and never log them.";
export const cliSnippet = `import { createClient } from '@pollybase/sdk';

const db = createClient(
  process.env.POLLYBASE_URL,
  process.env.POLLYBASE_API_KEY,
);

const databases = await db.databases();
const tables = await db.tables();`;
