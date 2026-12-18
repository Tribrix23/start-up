// Supplied design fixtures for the UI-only connected preview. These are not live observations.
export const previewDatabases = [
  { name: "us-east-1-primary", provider: "AWS RDS", capacityLabel: "AWS RDS (PostgreSQL)", role: "Primary · Write", latency: "8.2 ms", status: "Reachable", queries: 742, region: "us-east-1", used: 142.4, capacity: 200 },
  { name: "eu-west-1-mirror", provider: "Neon", capacityLabel: "Neon (Serverless PG)", role: "Replica · Read", latency: "12.4 ms", status: "Reachable", queries: 384, region: "eu-west-1", used: 68.2, capacity: 100 },
  { name: "us-east-1-atlas", provider: "MongoDB Atlas", capacityLabel: "MongoDB Atlas (Docs)", role: "Document Shard", latency: "9.7 ms", status: "Reachable", queries: 196, region: "atlas-docs", used: 54, capacity: 100 },
  { name: "ap-south-1-edge", provider: "Supabase", capacityLabel: "Supabase (Edge Mirror)", role: "Read Edge", latency: "18.9 ms", status: "Elevated lag", queries: 107, region: "ap-south-1", used: 31.8, capacity: 50 },
] as const;

export const previewMetrics = [
  { label: "Total Queries", value: "1,428,910", change: "+6.4%", ticks: ["20K", "10K", "0"], path: "M0,128 L128,96 L257,62 L385,108 L514,114 L642,142 L771,158 L900,136" },
  { label: "P95 Latency", value: "11.4 ms", change: "-1.2 ms", ticks: ["30ms", "15ms", "0ms"], path: "M0,140 L128,124 L257,132 L385,104 L514,118 L642,92 L771,108 L900,86" },
  { label: "Replication Lag", value: "6 ms", change: "3 regions", ticks: ["20ms", "10ms", "0ms"], path: "M0,152 L128,146 L257,140 L385,148 L514,132 L642,144 L771,138 L900,148" },
] as const;
