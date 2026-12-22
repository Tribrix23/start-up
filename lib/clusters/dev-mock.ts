import "server-only";
import { randomUUID } from "node:crypto";
import type { ClusterDraft } from "@/lib/dashboard/cluster-config";
import type { RegisteredDatabase } from "./database-overview";
import type { TopologyGraph } from "./topology";
import { DEV_BYPASS_USER } from "@/lib/auth/dev-bypass";

type StoredCluster = ClusterDraft & {
  id: string;
  description: string;
  region: string;
  maintenance: string;
  status: "active" | "paused";
  createdAt: string;
};

type CidrRule = { id: string; cidr: string; description: string; createdAt: string };
type ClusterKey = { id: string; name: string; environment: string; prefix: string; scopes: string[]; createdAt: string; lastUsedAt: string | null };
type AutomationRule = { id: string; name: string; policyId: string; intervalSeconds: number; enabled: boolean; running: boolean; nextRun: string };
type AutomationRun = { id: string; name: string; status: "running" | "succeeded" | "failed" | "stopped"; summary: string; startedAt: string; finishedAt: string | null };

const CLUSTER_POPULATED_ID = "11111111-1111-4111-8111-111111111111";
const CLUSTER_EMPTY_ID = "22222222-2222-4222-8222-222222222222";
const DB_PRIMARY_ID = "33333333-3333-4333-8333-333333333331";
const DB_REPLICA_ID = "33333333-3333-4333-8333-333333333332";
const POLICY_REPLICATION_ID = "44444444-4444-4444-8444-444444444441";

const nowIso = () => new Date().toISOString();

function createInitialStore() {
  const created = new Date(Date.now() - 1000 * 60 * 60 * 24 * 14).toISOString();
  const verified = new Date(Date.now() - 1000 * 60 * 4).toISOString();

  const clusters: StoredCluster[] = [
    {
      id: CLUSTER_POPULATED_ID,
      name: "david",
      plan: "Pro",
      planStatus: "active",
      topology: "Mirrored",
      audience: "Startup team",
      useCase: "Multi-provider HA topology",
      provider: "Multiple providers",
      databaseCount: 2,
      description: "Primary multi-region orchestration cluster for transactional Postgres workloads.",
      region: "ap-southeast-1",
      maintenance: "sunday",
      status: "active",
      createdAt: created,
    },
    {
      id: CLUSTER_EMPTY_ID,
      name: "sandbox-empty",
      plan: "Developer",
      planStatus: "active",
      topology: "Custom",
      audience: "Personal",
      useCase: "Zero-downtime migration",
      provider: "Neon",
      databaseCount: 0,
      description: "Clean staging cluster with no databases connected (empty-state testing).",
      region: "us-east-1",
      maintenance: "saturday",
      status: "active",
      createdAt: created,
    },
  ];

  const databasesByCluster: Record<string, RegisteredDatabase[]> = {
    [CLUSTER_POPULATED_ID]: [
      {
        id: DB_PRIMARY_ID,
        name: "core-primary-neon",
        adapter: "neon",
        region: "ap-southeast-1",
        host: "ep-cool-forest-123456.ap-southeast-1.aws.neon.tech",
        database: "pollybase_prod",
        status: "connected",
        version: "PostgreSQL 16.4",
        latencyMs: 14,
        verifiedAt: verified,
        capacityBytes: 4_820_000_000,
        capacityCheckedAt: verified,
        telemetry: {
          source: "dev-mock",
          queryCalls: 18420,
          replicationLagMs: 0,
          samples: [
            { at: new Date(Date.now() - 3600_000 * 5).toISOString(), latencyMs: 16, queryCalls: 2900, replicationLagMs: 0 },
            { at: new Date(Date.now() - 3600_000 * 4).toISOString(), latencyMs: 15, queryCalls: 3120, replicationLagMs: 0 },
            { at: new Date(Date.now() - 3600_000 * 3).toISOString(), latencyMs: 18, queryCalls: 3450, replicationLagMs: 0 },
            { at: new Date(Date.now() - 3600_000 * 2).toISOString(), latencyMs: 14, queryCalls: 3210, replicationLagMs: 0 },
            { at: new Date(Date.now() - 3600_000).toISOString(), latencyMs: 13, queryCalls: 2980, replicationLagMs: 0 },
            { at: verified, latencyMs: 14, queryCalls: 2760, replicationLagMs: 0 },
          ],
        },
      },
      {
        id: DB_REPLICA_ID,
        name: "analytics-replica-supa",
        adapter: "supabase",
        region: "us-east-1",
        host: "db.xqzkpollybase.supabase.co",
        database: "postgres",
        status: "connected",
        version: "PostgreSQL 16.3",
        latencyMs: 28,
        verifiedAt: verified,
        capacityBytes: 3_190_000_000,
        capacityCheckedAt: verified,
        telemetry: {
          source: "dev-mock",
          queryCalls: 9410,
          replicationLagMs: 42,
          samples: [
            { at: new Date(Date.now() - 3600_000 * 5).toISOString(), latencyMs: 31, queryCalls: 1410, replicationLagMs: 48 },
            { at: new Date(Date.now() - 3600_000 * 4).toISOString(), latencyMs: 29, queryCalls: 1580, replicationLagMs: 44 },
            { at: new Date(Date.now() - 3600_000 * 3).toISOString(), latencyMs: 34, queryCalls: 1710, replicationLagMs: 52 },
            { at: new Date(Date.now() - 3600_000 * 2).toISOString(), latencyMs: 27, queryCalls: 1620, replicationLagMs: 39 },
            { at: new Date(Date.now() - 3600_000).toISOString(), latencyMs: 26, queryCalls: 1540, replicationLagMs: 41 },
            { at: verified, latencyMs: 28, queryCalls: 1550, replicationLagMs: 42 },
          ],
        },
      },
    ],
    [CLUSTER_EMPTY_ID]: [],
  };

  const topologyByCluster: Record<string, TopologyGraph> = {
    [CLUSTER_POPULATED_ID]: {
      revision: 1,
      positions: {
        [DB_PRIMARY_ID]: { x: 80, y: 120 },
        [DB_REPLICA_ID]: { x: 680, y: 120 },
      },
      edges: [
        {
          id: POLICY_REPLICATION_ID,
          source: DB_PRIMARY_ID,
          target: DB_REPLICA_ID,
          type: "replication",
          name: "Primary to Read Mirror",
          description: "Asynchronous logical replication stream for read-heavy analytics queries.",
          position: { x: 380, y: 240 },
          settings: { mode: "asynchronous" },
        },
      ],
    },
    [CLUSTER_EMPTY_ID]: { revision: 1, positions: {}, edges: [] },
  };

  const automationsByCluster: Record<string, { rules: AutomationRule[]; runs: AutomationRun[] }> = {
    [CLUSTER_POPULATED_ID]: {
      rules: [],
      runs: [],
    },
    [CLUSTER_EMPTY_ID]: {
      rules: [],
      runs: [],
    },
  };

  const cidrByCluster: Record<string, CidrRule[]> = {
    [CLUSTER_POPULATED_ID]: [
      { id: "55555555-5555-4555-8555-555555555551", cidr: "203.0.113.0/24", description: "Office VPN gateway", createdAt: created },
    ],
    [CLUSTER_EMPTY_ID]: [],
  };

  const keysByCluster: Record<string, ClusterKey[]> = {
    [CLUSTER_POPULATED_ID]: [
      { id: "66666666-6666-4666-8666-666666666661", name: "Local Dev Gateway", environment: "development", prefix: "pb_dev_9f2a1c", scopes: ["clusters:read", "topology:write"], createdAt: created, lastUsedAt: verified },
    ],
    [CLUSTER_EMPTY_ID]: [],
  };

  const account = {
    profile: { firstName: DEV_BYPASS_USER.firstName, lastName: DEV_BYPASS_USER.lastName, email: DEV_BYPASS_USER.email, username: DEV_BYPASS_USER.id },
    settings: { theme: "light", tint: 0, contrast: 23, brightness: 100, layerContrast: 100, sidebar: "Expand on hover", shortcuts: undefined as Record<string, boolean> | undefined },
    sessions: [
      { id: "sess-current", current: true, createdAt: verified, metadata: { deviceModel: "Local Dev Browser", os: "Windows", browser: "Chrome", location: "Localhost (Dev Auth Bypass)" } },
    ],
    notifications: {
      primaryEmail: DEV_BYPASS_USER.email,
      backupEmail: "",
      digest: "Weekly on Monday",
      quiet: false,
      alerts: {
        failoverEmail: true, failoverInApp: true,
        securityEmail: true, securityInApp: true,
        migrationEmail: false, migrationInApp: true,
        billingEmail: true, billingInApp: true,
      },
    },
    billing: {
      details: { email: DEV_BYPASS_USER.email, entity: "Pollybase Dev Workspace", country: "Philippines" },
      subscription: { plan: "Pro", status: "Active", monthlyCents: 2200, databaseLimit: 10, topologyLimit: 5, seatLimit: 5 },
      usage: { databases: 2, topologies: 1, seats: 1 },
      invoices: [
        { id: "inv-001", number: "PB-2026-001", date: created, amountCents: 2200, currency: "USD", status: "Paid" },
      ],
      methods: [] as { label: string }[],
      setup: { method: "card", business: true, organization: "Pollybase Dev", region: "Philippines", address: "", taxType: "Philippines - PH TIN", taxNumber: "", default: true, primaryAddress: true },
    },
    events: [
      { id: "evt-1", current: true, createdAt: verified, category: "Security", event: "Dev auth bypass active (local development only)", source: "Local UI Dev", status: "Active", metadata: { os: "Windows", browser: "Chrome", location: "127.0.0.1" } },
    ],
  };

  return { clusters, databasesByCluster, topologyByCluster, automationsByCluster, cidrByCluster, keysByCluster, account };
}

type DevMockStore = ReturnType<typeof createInitialStore>;
const globalKey = "__pollybaseDevMockStore";
function store(): DevMockStore {
  const bag = globalThis as unknown as Record<string, DevMockStore | undefined>;
  if (!bag[globalKey]) bag[globalKey] = createInitialStore();
  return bag[globalKey]!;
}

export function listMockClusters(): (ClusterDraft & { id: string })[] {
  const s = store();
  return s.clusters.map(cluster => ({
    id: cluster.id,
    name: cluster.name,
    plan: cluster.plan,
    planStatus: cluster.planStatus,
    topology: cluster.topology,
    audience: cluster.audience,
    useCase: cluster.useCase,
    provider: cluster.provider,
    databaseCount: (s.databasesByCluster[cluster.id] ?? []).length,
  }));
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const text = await request.text();
    return text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export async function handleDevMockGo(request: Request, path: string): Promise<Response> {
  const s = store();
  const [pathname] = path.split("?");
  const method = request.method.toUpperCase();
  const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

  if (pathname === "/api/clusters") {
    if (method === "GET") return json({ clusters: listMockClusters() });
    if (method === "POST") {
      const body = await readJsonBody(request);
      const id = randomUUID();
      const created: StoredCluster = {
        id,
        name: String(body.name ?? "new-cluster"),
        plan: String(body.plan ?? "Developer"),
        planStatus: "active",
        topology: String(body.topology ?? "Custom"),
        audience: String(body.audience ?? "Personal"),
        useCase: String(body.useCase ?? ""),
        provider: String(body.provider ?? "Multiple providers"),
        databaseCount: 0,
        description: "",
        region: "us-east-1",
        maintenance: "sunday",
        status: "active",
        createdAt: nowIso(),
      };
      s.clusters.unshift(created);
      s.databasesByCluster[id] = [];
      s.topologyByCluster[id] = { revision: 1, positions: {}, edges: [] };
      s.automationsByCluster[id] = { rules: [], runs: [] };
      s.cidrByCluster[id] = [];
      s.keysByCluster[id] = [];
      return json({ cluster: { ...created } }, 201);
    }
  }

  const clusterMatch = pathname.match(/^\/api\/clusters\/([a-f0-9-]{36})(?:\/(.*))?$/);
  if (clusterMatch) {
    const [, id, rest = ""] = clusterMatch;
    const cluster = s.clusters.find(item => item.id === id);
    if (!cluster) return json({ error: "Cluster not found." }, 404);

    if (!rest && method === "DELETE") {
      s.clusters = s.clusters.filter(item => item.id !== id);
      return json({ deleted: true });
    }

    if (rest === "databases") {
      if (method === "GET") return json({ databases: s.databasesByCluster[id] ?? [] });
      if (method === "POST") {
        const body = await readJsonBody(request);
        const db: RegisteredDatabase = {
          id: randomUUID(),
          name: String(body.name ?? "mock-database"),
          adapter: String(body.adapter ?? "postgres"),
          region: String(body.region ?? "us-east-1"),
          host: String(body.host ?? "db.mock.local"),
          database: String(body.database ?? "postgres"),
          status: "connected",
          version: "PostgreSQL 16.4",
          latencyMs: 18,
          verifiedAt: nowIso(),
          capacityBytes: 1_250_000_000,
          capacityCheckedAt: nowIso(),
        };
        s.databasesByCluster[id] = [...(s.databasesByCluster[id] ?? []), db];
        return json({ database: db }, 201);
      }
    }

    if (rest === "databases/test" && method === "POST") {
      return json({ ok: true, latencyMs: 16, version: "PostgreSQL 16.4 (dev mock)", tls: true });
    }

    const dbItemMatch = rest.match(/^databases\/([a-f0-9-]{36})(?:\/(test|observe))?$/);
    if (dbItemMatch) {
      const [, dbId, op] = dbItemMatch;
      const list = s.databasesByCluster[id] ?? [];
      const db = list.find(item => item.id === dbId);
      if (!db) return json({ error: "Database not found." }, 404);
      if (!op && method === "DELETE") {
        s.databasesByCluster[id] = list.filter(item => item.id !== dbId);
        return json({ deleted: true });
      }
      if (op === "test" || op === "observe") {
        db.verifiedAt = nowIso();
        db.latencyMs = 14 + Math.floor(Math.random() * 12);
        return json({ database: db, ok: true });
      }
    }

    if (rest === "topology") {
      const graph = s.topologyByCluster[id] ?? { revision: 1, positions: {}, edges: [] };
      if (method === "GET") return json(graph);
      if (method === "PUT") {
        const body = await readJsonBody(request);
        const updated: TopologyGraph = {
          revision: graph.revision + 1,
          positions: (body.positions as TopologyGraph["positions"]) ?? graph.positions,
          edges: (body.edges as TopologyGraph["edges"]) ?? graph.edges,
        };
        s.topologyByCluster[id] = updated;
        return json(updated);
      }
    }

    if (rest === "automations") {
      const bucket = s.automationsByCluster[id] ?? (s.automationsByCluster[id] = { rules: [], runs: [] });
      if (method === "GET") return json(bucket);
      if (method === "POST") {
        const body = await readJsonBody(request);
        const rule: AutomationRule = {
          id: randomUUID(),
          name: String(body.name ?? "Policy health check"),
          policyId: String(body.policyId ?? ""),
          intervalSeconds: Number(body.intervalSeconds ?? 300),
          enabled: true,
          running: false,
          nextRun: new Date(Date.now() + Number(body.intervalSeconds ?? 300) * 1000).toISOString(),
        };
        bucket.rules.unshift(rule);
        return json({ rule }, 201);
      }
    }

    const autoMatch = rest.match(/^automations\/([a-f0-9-]{36})(?:\/(run))?$/);
    if (autoMatch) {
      const [, ruleId, op] = autoMatch;
      const bucket = s.automationsByCluster[id] ?? { rules: [], runs: [] };
      const rule = bucket.rules.find(item => item.id === ruleId);
      if (!rule) return json({ error: "Automation rule not found." }, 404);
      if (op === "run" && method === "POST") {
        bucket.runs.unshift({
          id: randomUUID(),
          name: rule.name,
          status: "succeeded",
          summary: "All policy databases responded within 28 ms (TLS verified).",
          startedAt: nowIso(),
          finishedAt: nowIso(),
        });
        return json({ queued: true });
      }
      if (!op && method === "PATCH") {
        const body = await readJsonBody(request);
        if (typeof body.enabled === "boolean") rule.enabled = body.enabled;
        return json({ rule });
      }
    }

    if (rest === "settings") {
      if (method === "GET") {
        return json({
          name: cluster.name,
          description: cluster.description,
          region: cluster.region,
          maintenance: cluster.maintenance,
          status: cluster.status,
          createdAt: cluster.createdAt,
          rules: s.cidrByCluster[id] ?? [],
        });
      }
      if (method === "PATCH") {
        const body = await readJsonBody(request);
        if (typeof body.name === "string") cluster.name = body.name;
        if (typeof body.description === "string") cluster.description = body.description;
        if (typeof body.region === "string") cluster.region = body.region;
        if (typeof body.maintenance === "string") cluster.maintenance = body.maintenance;
        return json({ saved: true });
      }
    }

    if (rest === "lifecycle" && method === "POST") {
      const body = await readJsonBody(request);
      cluster.status = body.action === "pause" ? "paused" : "active";
      return json({ status: cluster.status });
    }

    if (rest === "cidr" && method === "POST") {
      const body = await readJsonBody(request);
      const rule: CidrRule = {
        id: randomUUID(),
        cidr: String(body.cidr ?? ""),
        description: String(body.description ?? ""),
        createdAt: nowIso(),
      };
      s.cidrByCluster[id] = [...(s.cidrByCluster[id] ?? []), rule];
      return json({ rule }, 201);
    }

    const cidrMatch = rest.match(/^cidr\/([a-f0-9-]{36})$/);
    if (cidrMatch && method === "DELETE") {
      s.cidrByCluster[id] = (s.cidrByCluster[id] ?? []).filter(r => r.id !== cidrMatch[1]);
      return json({ deleted: true });
    }

    if (rest === "keys") {
      if (method === "GET") return json({ keys: s.keysByCluster[id] ?? [] });
      if (method === "POST") {
        const body = await readJsonBody(request);
        const secret = `pb_${body.environment === "production" ? "live" : "dev"}_${randomUUID().replace(/-/g, "")}`;
        const key: ClusterKey = {
          id: randomUUID(),
          name: String(body.name ?? "API Key"),
          environment: String(body.environment ?? "development"),
          prefix: secret.slice(0, 14),
          scopes: Array.isArray(body.scopes) ? body.scopes.map(String) : ["clusters:read"],
          createdAt: nowIso(),
          lastUsedAt: null,
        };
        s.keysByCluster[id] = [key, ...(s.keysByCluster[id] ?? [])];
        return json({ key, secret }, 201);
      }
    }

    const keyMatch = rest.match(/^keys\/([a-f0-9-]{36})$/);
    if (keyMatch && method === "DELETE") {
      s.keysByCluster[id] = (s.keysByCluster[id] ?? []).filter(k => k.id !== keyMatch[1]);
      return json({ revoked: true });
    }

    if (rest.startsWith("sharding") || rest.startsWith("sql-sharding")) {
      return json({ enabled: false, collections: [], shards: [], sources: [], jobs: [], nodes: [], status: "inactive" });
    }
  }

  if (pathname === "/api/account") {
    return json({ profile: s.account.profile, settings: s.account.settings, sessions: s.account.sessions });
  }
  if (pathname === "/api/account/profile" && method === "PATCH") {
    const body = await readJsonBody(request);
    if (typeof body.firstName === "string") s.account.profile.firstName = body.firstName;
    if (typeof body.lastName === "string") s.account.profile.lastName = body.lastName;
    if (typeof body.username === "string") s.account.profile.username = body.username;
    return json({ saved: true });
  }
  if (pathname === "/api/account/preferences" && method === "PUT") {
    const body = await readJsonBody(request);
    Object.assign(s.account.settings, body);
    return json({ saved: true });
  }
  if (pathname === "/api/account/notifications") {
    if (method === "GET") return json(s.account.notifications);
    const body = await readJsonBody(request);
    Object.assign(s.account.notifications, body);
    return json({ saved: true });
  }
  if (pathname === "/api/account/billing") {
    if (method === "GET") return json(s.account.billing);
    const body = await readJsonBody(request);
    Object.assign(s.account.billing.details, body);
    return json({ saved: true });
  }
  if (pathname === "/api/account/billing/payment-setup" && method === "POST") {
    const body = await readJsonBody(request);
    Object.assign(s.account.billing.setup, body);
    return json({ saved: true });
  }
  if (pathname === "/api/account/activity") {
    return json({ events: s.account.events });
  }
  if (pathname === "/api/account/sessions/revoke" || pathname === "/api/account/sessions/signout") {
    return json({ revoked: true, signedOutCurrent: false });
  }

  return json({ ok: true });
}
