export const dataGuides = {
  "data-workspace": {
    title: "Data Workspace",
    description:
      "Find the right table across connected databases, check where each row lives, and move between Explorer, SQL, and Schema.",
    href: "/docs/data-management/data-workspace",
  },
  "table-editor": {
    title: "Table Editor",
    description:
      "Create a small notes table in Explorer. Add a row, change its title, and use its ID to check that you edited the right record.",
    href: "/docs/data-management/table-editor",
  },
  "sql-editor": {
    title: "SQL Editor",
    description:
      "Run a SELECT against a specific database, compare results across connections, and understand what happens when a script stops halfway through.",
    href: "/docs/data-management/sql-editor",
  },
  "schema-management": {
    title: "Schema management",
    description:
      "Read a relationship diagram, inspect the columns behind a link, and add a field without breaking existing rows.",
    href: "/docs/data-management/schema-management",
  },
  "import-and-export": {
    title: "Import & export",
    description:
      "Load a CSV into an ordinary PostgreSQL table, verify the rows, and save a portable copy of the data through the Table API.",
    href: "/docs/data-management/import-and-export",
  },
  migrations: {
    title: "Migrations",
    description:
      "Copy PostgreSQL tables or move logical records between policies. Review the destination, verify what arrived, and decide when to switch your app.",
    href: "/docs/data-management/migrations",
  },
} as const;

export const scalingGuides = {
  sharding: {
    title: "Sharding",
    description:
      "Distribute a table across databases and choose how many copies to keep. Follow a category and its items from the original table to their shard owners.",
    href: "/docs/scaling-and-reliability/sharding",
  },
  replication: {
    title: "Replication",
    description:
      "Keep a read-only copy of a table on another database. Choose a compatible mode, deploy the table, and check how recently the copy caught up.",
    href: "/docs/scaling-and-reliability/replication",
  },
  routing: {
    title: "Routing",
    description:
      "Follow a read from your application to the source or a replica. Choose when a recent copy is enough and when you need the source.",
    href: "/docs/scaling-and-reliability/routing",
  },
  resilience: {
    title: "Resilience",
    description:
      "See what happens when a replica stops responding, which requests can keep running, and when a planned change of writer is possible.",
    href: "/docs/scaling-and-reliability/resilience",
  },
  rebalancing: {
    title: "Rebalancing",
    description:
      "Change which databases store a sharded table. Follow a group of rows as Pollybase copies it, verifies it, and changes its owners.",
    href: "/docs/scaling-and-reliability/rebalancing",
  },
  "backups-and-recovery": {
    title: "Backups & recovery",
    description:
      "Create an encrypted snapshot, restore a separate copy, and check the recovered data before putting it back into service.",
    href: "/docs/scaling-and-reliability/backups-and-recovery",
  },
} as const;

type Guide =
  (typeof dataGuides)[keyof typeof dataGuides] | (typeof scalingGuides)[keyof typeof scalingGuides];

export function operationsMetadata(page: Guide) {
  const section = page.href.startsWith("/docs/data-management/")
    ? "Data management"
    : "Scaling & reliability";
  return { title: page.title + " — " + section + " — Pollybase Docs", description: page.description };
}
