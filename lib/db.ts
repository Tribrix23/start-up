import "server-only";
import { Pool } from "pg";

const databaseGlobal = globalThis as typeof globalThis & { pollybasePool?: Pool };

export function database() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not configured.");
  return databaseGlobal.pollybasePool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 5, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000 });
}
