import { ArrowsClockwise, ClockCounterClockwise, GridFour, Table } from "@phosphor-icons/react";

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

export const features = [
  {
    visual: "shards",
    icon: GridFour,
    title: "Sharding",
    text: "Hash & range shard placement with hotspot detection and rebalance previews.",
  },
  {
    visual: "replication",
    icon: ArrowsClockwise,
    title: "Replication",
    text: "Sync and async pipelines with lag telemetry and guarded failover review.",
  },
  {
    visual: "query",
    icon: Table,
    title: "Table Explorer",
    text: "Browse tables, filter rows, and inspect individual records in your cluster.",
  },
  {
    visual: "backups",
    icon: ClockCounterClockwise,
    title: "Backups & Restore",
    text: "Take a snapshot and restore a verified copy without overwriting live data.",
  },
] as const;

