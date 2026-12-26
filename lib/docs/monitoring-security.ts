export const monitoringGuides = {
  metrics: {
    title: "Metrics",
    description:
      "Read a monitoring chart one observation at a time. See how a failed probe changes the line and why a missing value differs from zero.",
    href: "/docs/monitoring/metrics",
  },
  "logs-and-alerts": {
    title: "Logs & alerts",
    description:
      "Trace a request from your app to a gateway event, then set an alert for a condition you want to catch again.",
    href: "/docs/monitoring/logs-and-alerts",
  },
  "query-performance": {
    title: "Query performance",
    description:
      "A slow screen can spend time in the app, the gateway, or the database. Compare the right measurements before changing a query.",
    href: "/docs/monitoring/query-performance",
  },
  "usage-and-limits": {
    title: "Usage & limits",
    description:
      "Separate database size from account storage and concurrent work. Find the limit behind a full storage bar or a busy gateway.",
    href: "/docs/monitoring/usage-and-limits",
  },
} as const;

export const securityGuides = {
  "api-keys": {
    title: "API keys",
    description:
      "Give a server access to one cluster, check its permissions, and replace a key without interrupting a working integration.",
    href: "/docs/security/api-keys",
  },
  "access-control": {
    title: "Access control",
    description:
      "Follow a request to edit a note. See where your app checks who owns it and where Pollybase checks what your server can do.",
    href: "/docs/security/access-control",
  },
  "network-security": {
    title: "Network security",
    description:
      "Control which networks can reach your cluster. Check the address Pollybase sees, test a rule, and keep a way to recover access.",
    href: "/docs/security/network-security",
  },
  "vpc-agents": {
    title: "VPC agents",
    description:
      "Read the VPC Agent Bridge blueprint and learn what needs to be in place before a private database can serve requests.",
    href: "/docs/security/vpc-agents",
  },
  encryption: {
    title: "Encryption",
    description:
      "Follow a database credential from a connection test to storage. Learn what each security indicator covers and where to look if a check fails.",
    href: "/docs/security/encryption",
  },
} as const;

type Guide =
  | (typeof monitoringGuides)[keyof typeof monitoringGuides]
  | (typeof securityGuides)[keyof typeof securityGuides];

export function guideMetadata(page: Guide) {
  const section = page.href.startsWith("/docs/monitoring/") ? "Monitoring" : "Security";
  return { title: page.title + " — " + section + " — Pollybase Docs", description: page.description };
}
