export const frameworks = [
  { id: "react", name: "React", package: "@pollybase/react", group: "Web" },
  { id: "nextjs", name: "Next.js", package: "@pollybase/nextjs", group: "Web" },
  { id: "vue", name: "Vue", package: "@pollybase/vue", group: "Web" },
  { id: "vite", name: "Vite", package: "@pollybase/vite", group: "Web" },
  { id: "svelte", name: "SvelteKit", package: "@pollybase/svelte", group: "Web" },
  { id: "kotlin", name: "Kotlin", package: "com.pollybase:sdk-kt", group: "Mobile" },
  { id: "expo", name: "Expo React Native", package: "@pollybase/expo", group: "Mobile" },
  { id: "flutter", name: "Flutter", package: "pollybase_flutter", group: "Mobile" },
  { id: "swift", name: "iOS Swift", package: "PollybaseSwift", group: "Mobile" },
  { id: "django", name: "Django", package: "pollybase-django", group: "Backend" },
] as const;

export const coreGuides = [
  {
    id: "topology",
    title: "Cluster Topology",
    description: "Connect TLS-verified databases and define orchestration policies.",
    paragraphs: [
      "Create a cluster from your dashboard, then open its workspace. Databases registers independently hosted PostgreSQL / AWS RDS, Neon, Supabase, and MongoDB Atlas instances via connection URI or host credentials.",
      "Connection tests perform live authentication over mandatory TLS 1.2+ with certificate and hostname verification. Saved credentials are encrypted with AES-256-GCM on the server and are never returned to the browser.",
      "Topology provides the visual orchestration canvas for linking compatible databases into Sharding, Replication, Routing, and Resilience policies. Manage active policies under Policies and schedule read-only health checks under Automation.",
    ],
  },
  {
    id: "authentication",
    title: "Authentication & Tokens",
    description: "Manage sessions, MFA, scoped cluster API keys, and access tokens.",
    paragraphs: [
      "Dashboard accounts use server-side session cookies with email verification, optional MFA (authenticator app, passkeys, email codes, and recovery codes), and per-device session revocation in Account Settings.",
      "Cluster Settings → API Keys generates scoped development and production cluster keys (shown once and stored as SHA-256 hashes), while Account Settings → Access Tokens issues scoped personal access tokens. Keys honor cluster CIDR allowlists, pause state, and destructive-action MFA rules.",
      "Keep database credentials and privileged API keys strictly on a trusted server. Never embed them in browser bundles, mobile app resources, public repositories, URLs, or shared screenshots.",
    ],
  },
  {
    id: "api",
    title: "REST & Sharding API",
    description: "Route cluster operations, inspect health metrics, and configure sharding.",
    paragraphs: [
      "Authenticated cluster endpoints under /api/clusters/{clusterId} manage cluster settings, database verification, topology graphs, automation rules, and table/collection sharding runtimes.",
      "Overview tracks verified connection-check latency, storage size snapshots, and aggregate PostgreSQL metrics (pg_stat_statements and pg_stat_replication) when exposed by your provider without reading query text.",
      "Data Workspace includes Explorer, SQL, and Schema views. Direct public query execution and realtime row-level streaming are separate gateway capabilities and remain disabled until a query gateway is configured.",
    ],
  },
] as const;

export const agentSnippet = "Help me set up Pollybase for my project:\n1. Sign in to the dashboard and create a cluster.\n2. Register and verify your TLS-enabled databases under Databases.\n3. Configure Topology policies, Automation health checks, and scoped API keys under Cluster Settings.";
export const cliSnippet = "npm install @pollybase/cli --save-dev\nnpx pollybase cluster init prod-us-east --mode=mirrored";
