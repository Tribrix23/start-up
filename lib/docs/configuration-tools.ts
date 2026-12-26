export const configurationGuides = {
  "cluster-settings": {
    title: "Cluster settings",
    description:
      "Rename a cluster, verify its identity and pause gateway access for maintenance. Follow a test cluster through each change.",
    href: "/docs/configuration/cluster-settings",
  },
  infrastructure: {
    title: "Infrastructure",
    description:
      "Read the limits running on your cluster today. See what changes when you request a new compute tier and how to check the result.",
    href: "/docs/configuration/infrastructure",
  },
  "connection-pooling": {
    title: "Connection pooling",
    description:
      "Follow two gateways as they borrow and return database connections. Learn why an idle connection still occupies a slot and when a larger pool can help.",
    href: "/docs/configuration/connection-pooling",
  },
  "storage-allocation": {
    title: "Storage allocation",
    description:
      "Move unused capacity between PollyDB partitions. Work through a resize that leaves room for backups and keeps the same account allowance.",
    href: "/docs/configuration/storage-allocation",
  },
  integrations: {
    title: "Integrations",
    description:
      "See which events the adapter previews describe and where to check a real alert today. Use a test incident to plan who should hear about it.",
    href: "/docs/configuration/integrations",
  },
  "plans-and-billing": {
    title: "Plans & billing",
    description:
      "Check the plan on your account, find the allowance behind a disabled action and confirm what changed after an upgrade.",
    href: "/docs/configuration/plans-and-billing",
  },
} as const;
export const toolGuides = {
  "pollybase-cli": {
    title: "Pollybase CLI",
    description:
      "Connect a terminal to an existing cluster or create a new one. Learn how the workspace name determines which path the CLI takes.",
    href: "/docs/tools/pollybase-cli",
  },
  "agent-prompts": {
    title: "Agent prompts",
    description:
      "Guide a coding assistant from table discovery to a small, testable change. Start with a prompt you can copy and decide what the assistant may do at each step.",
    href: "/docs/tools/agent-prompts",
  },
  "mcp-integration": {
    title: "MCP integration",
    description:
      "Design a read-only tool that lets an assistant list approved tables. This example uses a Model Context Protocol server you operate and the existing Pollybase gateway.",
    href: "/docs/tools/mcp-integration",
  },
} as const;

type Guide =
  | (typeof configurationGuides)[keyof typeof configurationGuides]
  | (typeof toolGuides)[keyof typeof toolGuides];

export function guideMetadata(page: Guide) {
  const section = page.href.startsWith("/docs/tools/") ? "Tools" : "Configuration";
  return { title: page.title + " — " + section + " — Pollybase Docs", description: page.description };
}
