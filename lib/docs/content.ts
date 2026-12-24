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

export type FrameworkItem = (typeof frameworks)[number];

export const coreGuides = [
  { id: "topology", title: "Cluster Topology", description: "Configure replication modes and regional failover.", paragraphs: ["Create a cluster configuration from your dashboard, then open its workspace. Databases lists the independently hosted instances associated with that cluster.", "Use Connect database to choose a provider adapter and enter either a connection URI or host credentials. In this UI preview, credentials are not sent or saved and connectivity is not tested.", "Topology shows the orchestration canvas. Sharding, replication, routing, and resilience have dedicated tabs under Policies. Live linking and policy execution require a backend connection service."] },
  { id: "authentication", title: "Authentication & Tokens", description: "Manage scoped service keys and client sessions.", paragraphs: ["Account and cluster screens are currently interface previews. The user ID in a route is a navigation reference and does not provide authentication or authorization.", "Cluster Settings includes Security and API Keys. Development and production key tables are separate; this preview does not generate usable keys or enforce database transport settings.", "Keep database credentials and privileged service tokens on a trusted server. Never place them in browser bundles, mobile app resources, public repositories, URLs, or shared screenshots."] },
  { id: "api", title: "REST & Realtime API", description: "Query schemas and subscribe to row-level streams.", paragraphs: ["Data Workspace contains Explorer, SQL, and Schema tabs. SQL execution stays disabled until a real target database and execution service are available.", "The current interface does not expose a live REST or realtime API. Endpoint contracts, authentication scopes, and streaming capabilities need to be documented when those services are implemented.", "Monitoring and Logs & Alerts provide empty states for telemetry and events. Sample observations shown through the connected design preview are fixtures, not live database measurements."] },
] as const;

export type CoreGuide = (typeof coreGuides)[number];

export function frameworkParagraphs(item: FrameworkItem): readonly string[] {
  return [
    `${item.package} is the ${item.name} integration reference in this documentation preview. Verify package availability and compatibility before installation; SDK APIs are not yet documented.`,
    "Begin by reviewing your cluster configuration and the connection options in the Databases section of the dashboard. Live SDK access will require an implemented backend and documented API contracts.",
    "Keep database credentials and privileged service keys on your server. Browser and mobile applications should use an appropriately scoped application API; do not embed database connection strings in client code.",
  ];
}

export const agentSnippet = "Help me get set up with Pollybase. Do the following:\n1. Open the dashboard and create a cluster configuration draft.\n2. Review the provider and connection options in Databases.\n3. Explore Topology and Policies. Do not transmit credentials until a verified backend connection service is available.";
export const cliSnippet = "npm install @pollybase/cli --save-dev\nnpx pollybase cluster init prod-us-east --mode=raid1";
