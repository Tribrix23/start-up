export const providerMarks = [
  { slug: "postgresql", name: "PostgreSQL" },
  { slug: "mysql", name: "MySQL" },
  { slug: "mongodb", name: "MongoDB" },
  { slug: "neon", name: "Neon" },
  { slug: "supabase", name: "Supabase" },
] as const;

export const featureCopy = {
  shards: {
    visual: "shards",
    title: "Sharding",
    text: "Hash & range shard placement with hotspot detection and rebalance previews.",
    detail:
      "Preview hash or range shard placement before changing your topology. Review node capacity and identify hotspots before rebalancing.",
  },
  replication: {
    visual: "replication",
    title: "Replication",
    text: "Sync and async pipelines with lag telemetry and guarded failover review.",
    detail:
      "Choose synchronous or asynchronous replication for each workload. Review replication lag and recovery objectives before approving a failover.",
  },
  query: {
    visual: "query",
    title: "Query Studio",
    text: "Federated SQL editor with execution plan graphs and read-only safeguards.",
    detail:
      "Explore connected data through a federated SQL workspace. Inspect execution plans and start with read-only access for safer investigation.",
  },
  warehouse: {
    visual: "warehouse",
    title: "Warehouses",
    text: "Consolidate operational tables into Snowflake or BigQuery with lineage.",
    detail:
      "Connect operational sources to an analytical warehouse. Review source-to-destination mappings and trace the lineage of consolidated tables.",
  },
} as const;
