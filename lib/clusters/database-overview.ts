export type RegisteredDatabase = {
  id: string;
  name: string;
  adapter: string;
  pollydbIsolation?: "shared" | "queued" | "failed" | "ready";
  region: string;
  host: string;
  database: string;
  status: string;
  version: string;
  latencyMs: number;
  verifiedAt: string;
  capacityBytes?: number | null;
  capacityCheckedAt?: string | null;
  telemetry?: {
    source?:string;
    queryCalls?:number|null;
    replicationLagMs?:number|null;
    samples?:{at:string;latencyMs:number;queryCalls:number|null;replicationLagMs:number|null}[]|null;
  };
};

export function formatDatabaseBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KiB", "MiB", "GiB", "TiB"];
  const unit = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)) - 1, units.length - 1);
  return `${(bytes / 1024 ** (unit + 1)).toFixed(1)} ${units[unit]}`;
}

export const databaseProviderLabels: Record<string, string> = {
  pollybase: "Pollybase",
  postgres: "PostgreSQL / AWS RDS",
  neon: "Neon",
  supabase: "Supabase",
  mongo: "MongoDB Atlas",
};

export function databaseSetupProgress(databases: RegisteredDatabase[]) {
  const verified = databases.filter(database => database.status === "connected" && Number.isFinite(Date.parse(database.verifiedAt)));
  // Policy configuration is pending until the orchestration service supplies actual policies.
  const steps = [databases.length > 0, databases.length > 1, false, databases.length > 0 && verified.length === databases.length];
  return { steps, complete: steps.filter(Boolean).length, verified: verified.length };
}
