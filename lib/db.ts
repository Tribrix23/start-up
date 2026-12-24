import "server-only";
import { Pool } from "pg";
import { rdsConfig } from "./rds-config.ts";

const databaseGlobal = globalThis as typeof globalThis & { pollybasePool?: Pool };

export function database() {
  if (process.env.POLLYBASE_ROLE === 'frontend') throw new Error('Database access belongs on the API server.');
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not configured.");
  if (databaseGlobal.pollybasePool) return databaseGlobal.pollybasePool;
  const { DATABASE_URL, RDS_CA_PEM, RDS_PRIVATE_ENDPOINT } = process.env;
  const config = RDS_CA_PEM || RDS_PRIVATE_ENDPOINT
    ? rdsConfig(DATABASE_URL, RDS_CA_PEM ?? "", RDS_PRIVATE_ENDPOINT)
    : { connectionString: DATABASE_URL };
  return databaseGlobal.pollybasePool = new Pool({
    ...config, max: 5, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000,
  });
}
