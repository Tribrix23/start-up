import { ArrowsClockwise, Code, GridFour, Warehouse } from "@phosphor-icons/react";

export const providerMarks = [
  { slug: "postgresql", name: "PostgreSQL" },
  { slug: "mysql", name: "MySQL" },
  { slug: "mongodb", name: "MongoDB" },
  { slug: "neon", name: "Neon" },
  { slug: "supabase", name: "Supabase" },
];

export const migrationRows = [
  { source: "rds-east", status: "synced", type: "success" },
  { source: "neon-eu", status: "cdc 12ms", type: "indigo" },
  { source: "atlas-01", status: "verified", type: "neutral" },
  { source: "supabase-west", status: "preflight", type: "indigo" },
];

export const agentNodeGroups = [
  [[58, 64], [115, 40], [172, 65]],
  [[43, 77], [138, 52], [185, 88]],
  [[69, 90], [91, 55], [151, 73]],
];

export const features = [
  {
    visual: "shards",
    icon: GridFour,
    title: "Sharding",
    text: "Hash & range shard placement with hotspot detection and rebalance previews.",
    detail:
      "Preview hash or range shard placement before changing your topology. Review node capacity and identify hotspots before rebalancing.",
  },
  {
    visual: "replication",
    icon: ArrowsClockwise,
    title: "Replication",
    text: "Sync and async pipelines with lag telemetry and guarded failover review.",
    detail:
      "Choose synchronous or asynchronous replication for each workload. Review replication lag and recovery objectives before approving a failover.",
  },
  {
    visual: "query",
    icon: Code,
    title: "Table Explorer",
    text: "Browse tables, inspect columns, and work with records in your cluster workspace.",
    detail:
      "Open your cluster workspace to browse available tables and inspect their columns and records. Select a database or collection to work with its data; available actions depend on the source and your permissions.",
  },
  {
    visual: "warehouse",
    icon: Warehouse,
    title: "Warehouses",
    text: "Consolidate operational tables into Snowflake or BigQuery with lineage.",
    detail:
      "Connect operational sources to an analytical warehouse. Review source-to-destination mappings and trace the lineage of consolidated tables.",
  },
] as const;

