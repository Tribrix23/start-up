import { checkServerIdentity } from "node:tls";
import type { PoolConfig } from "pg";

// Keep the RDS identity separate from the optional PrivateLink transport address.
export function rdsConfig(connection: string, ca: string, endpoint?: string): PoolConfig {
  const url = new URL(connection);
  const server = url.hostname;
  if (!/^postgres(ql)?:$/.test(url.protocol) ||
      !/^[a-z0-9-]+\.[a-z0-9-]+\.[a-z0-9-]+\.rds\.amazonaws\.com$/.test(server) ||
      !url.username || !url.password || url.pathname.length < 2 ||
      (url.port && url.port !== "5432") || url.hash ||
      (url.search && url.search !== "?sslmode=verify-full")) {
    throw new Error("Expected a PostgreSQL RDS URL with credentials, database and optional sslmode=verify-full.");
  }
  if (endpoint && !/^vpce-[a-z0-9.-]+\.vpce\.amazonaws\.com$/.test(endpoint)) {
    throw new Error("Invalid RDS_PRIVATE_ENDPOINT hostname.");
  }
  const bundle = ca.replace(/\\n/g, "\n");
  if (!bundle.includes("-----BEGIN CERTIFICATE-----")) throw new Error("RDS_CA_PEM is required.");
  return {
    host: endpoint || server, port: 5432,
    user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    ssl: {
      ca: bundle, rejectUnauthorized: true,
      checkServerIdentity: (_, cert) => checkServerIdentity(server, cert),
    },
  };
}
