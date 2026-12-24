import { ArrowsClockwise, Code, GridFour, Warehouse } from "@phosphor-icons/react";
import { featureCopy, providerMarks } from "./product-copy";

export { providerMarks };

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
  { ...featureCopy.shards, icon: GridFour },
  { ...featureCopy.replication, icon: ArrowsClockwise },
  { ...featureCopy.query, icon: Code },
  { ...featureCopy.warehouse, icon: Warehouse },
] as const;

