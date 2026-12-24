export const frameworks = [
  { id: "react", name: "React", example: "sdk/react/Items.jsx", group: "Web" },
  { id: "nextjs", name: "Next.js", example: "sdk/nextjs/route.js", group: "Web" },
  { id: "vue", name: "Vue", example: "sdk/vue/Items.vue", group: "Web" },
  { id: "vite", name: "Vite", example: "sdk/vite/items.js", group: "Web" },
  { id: "svelte", name: "SvelteKit", example: "sdk/svelte/+server.js", group: "Web" },
  { id: "kotlin", name: "Kotlin", example: "sdk/kotlin/Items.kt", group: "Mobile" },
  { id: "expo", name: "Expo React Native", example: "sdk/expo/items.js", group: "Mobile" },
  { id: "flutter", name: "Flutter", example: "sdk/flutter/items.dart", group: "Mobile" },
  { id: "swift", name: "iOS Swift", example: "sdk/swift/Items.swift", group: "Mobile" },
  { id: "django", name: "Django", example: "sdk/django/views.py", group: "Backend" },
] as const;

export const coreGuides = [
  { id: "topology", title: "Cluster Topology", description: "Connect databases and configure routing.", paragraphs: ["Register databases with Connect database, then link them in Topology. Use Policies to deploy table sharding or replication.", "Automatic routing prefers eligible replicas for single-table reads. Strong reads stay on the source. Table promotion requires explicit confirmation."] },
  { id: "authentication", title: "Authentication & Tokens", description: "Create scoped cluster keys.", paragraphs: ["Open Cluster Settings → API Keys and create a key with only the permissions your server needs. Keep the key on your server.", "Authenticate users in your application and authorize each operation before calling Pollybase. Never forward arbitrary user-supplied queries or expose cluster keys to browsers or mobile apps."] },
  { id: "api", title: "Table API and JavaScript SDK", description: "Discover, read and insert rows through a cluster endpoint.", paragraphs: ["Create a cluster key with gateway:read for discovery and reads. Add gateway:write only for inserts. Set POLLYBASE_URL and POLLYBASE_API_KEY on your server.", "From the project root, run npm install ./sdk/javascript in your consuming server project using the correct relative path. Import createClient from @pollybase/sdk and call db.tables() to see routable names.", "GET /v1/tables lists tables. POST /v1/select reads a table and POST /v1/insert adds one row. When names overlap, pass databaseId or collectionId to db.from()."] },
] as const;

export const agentSnippet = "Connect my server to Pollybase using the local sdk/javascript package. Read POLLYBASE_URL and POLLYBASE_API_KEY from server environment variables, list tables with db.tables(), and ask me which table to expose. Keep cluster credentials private.";
export const cliSnippet = "npm install ./sdk/javascript";
