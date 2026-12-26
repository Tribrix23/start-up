export const apiGuides = {
  authentication: {
    title: "Authentication",
    description:
      "Create a cluster key, choose the permissions your server needs, and verify access with one read-only request.",
    href: "/docs/api-reference/authentication",
  },
  "cluster-endpoints": {
    title: "Cluster endpoints",
    description:
      "Use the URL from Connect to reach your cluster. Check the gateway version and choose a route for tables, records, or SQL.",
    href: "/docs/api-reference/cluster-endpoints",
  },
  "database-discovery": {
    title: "Database discovery",
    description:
      "Find the databases and tables your cluster exposes. Learn how to target the right copy when two databases use the same table name.",
    href: "/docs/api-reference/database-discovery",
  },
  "table-api": {
    title: "Table API",
    description:
      "Inspect a table’s columns, check where reads go, and return just the fields your app needs.",
    href: "/docs/api-reference/table-api",
  },
  "queries-and-filters": {
    title: "Queries & filters",
    description:
      "Build a search for notes one condition at a time. See which rows match and when a filter needs to scan multiple shards.",
    href: "/docs/api-reference/queries-and-filters",
  },
  "insert-update-delete": {
    title: "Insert, update & delete",
    description:
      "Create a test note, edit it only if its title still matches, and delete that same note. Sharded rows use a separate version check.",
    href: "/docs/api-reference/insert-update-delete",
  },
  "pagination-and-sorting": {
    title: "Pagination & sorting",
    description:
      "Choose a stable order and follow the cursor through a result set. Learn what can change between requests.",
    href: "/docs/api-reference/pagination-and-sorting",
  },
  "rate-limits": {
    title: "Rate limits",
    description:
      "Recognize a busy gateway, pace concurrent reads, and decide when a request can safely run again.",
    href: "/docs/api-reference/rate-limits",
  },
  "error-codes": {
    title: "Error codes",
    description:
      "Use the HTTP status, the gateway code, and the request ID to decide whether to change a request, wait, or check a write.",
    href: "/docs/api-reference/error-codes",
  },
} as const;

export function apiMetadata(page: (typeof apiGuides)[keyof typeof apiGuides]) {
  return { title: page.title + " — API reference — Pollybase Docs", description: page.description };
}
