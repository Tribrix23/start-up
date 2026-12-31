import { sections } from "./sidebar";

// Cross-section reading paths. Keep the sequential previous/next controls separate.
const lab = "resources/postgres-pagination";
const sql = "data-management/sql-editor";
const keys = "security/api-keys";
const table = "api-reference/table-api";
const setup = "getting-started/connect-database";
const examples = "resources/examples";
const concepts = "core-concepts/policies";
const performance = "monitoring/query-performance";
const troubleshooting = "resources/troubleshooting";

const reading: Record<string, string[]> = {
  "getting-started": ["core-concepts/pollydb", "core-concepts/clusters", examples],
  "core-concepts": [setup, "configuration/cluster-settings", "data-management/data-workspace"],
  sdks: [keys, table, examples],
  frameworks: ["sdks/configuration", keys, examples],
  "api-reference": ["sdks/error-handling", examples, keys],
  "data-management": [lab, table, "scaling-and-reliability/backups-and-recovery"],
  "scaling-and-reliability": [concepts, "core-concepts/topology", "monitoring/metrics"],
  monitoring: [troubleshooting, "configuration/connection-pooling", sql],
  security: [setup, "api-reference/authentication", "resources/best-practices"],
  configuration: ["core-concepts/clusters", "monitoring/usage-and-limits", keys],
  tools: ["api-reference/database-discovery", sql, keys],
  resources: ["getting-started", "sdks/error-handling", examples],

  "getting-started/create-cluster": ["configuration/cluster-settings", "core-concepts/pollydb"],
  "getting-started/connect-database": ["security/network-security", "core-concepts/databases"],
  "core-concepts/pollydb": ["configuration/storage-allocation", "data-management/table-editor"],
  "core-concepts/policies": ["scaling-and-reliability/replication", "scaling-and-reliability/sharding"],
  "core-concepts/topology": ["scaling-and-reliability/routing", "scaling-and-reliability/resilience"],
  "monitoring/metrics": [performance, "configuration/connection-pooling", troubleshooting],
  "security/vpc-agents": ["security/network-security", setup, "configuration/infrastructure"],
  "api-reference/pagination-and-sorting": [lab, examples],
  "frameworks/ios": ["sdks/swift", "api-reference/pagination-and-sorting"],
  "frameworks/android": ["sdks/kotlin", "api-reference/pagination-and-sorting"],
  "frameworks/flutter": ["sdks/dart", "api-reference/pagination-and-sorting"],
  "frameworks/django": ["sdks/python", keys],
  "frameworks/sveltekit": ["sdks/javascript-typescript", examples],
  "resources/examples": ["sdks/javascript-typescript", table, lab],
  [lab]: [performance, "api-reference/pagination-and-sorting", sql],
  [sql]: [lab, performance],
  [table]: ["data-management/table-editor", examples],
  [keys]: ["api-reference/authentication", "sdks/configuration"],
  [troubleshooting]: ["api-reference/error-codes", "monitoring/logs-and-alerts"],
};

const pages = new Map(sections.flatMap(section => section.items.map(page =>
  [page.href, { ...page, section: section.title }] as const)));

export function guideNavigation(path: string, previous: string, next: string) {
  const current = pages.get(path);
  if (!current) throw new Error("Unknown guide " + path);
  const key = path.slice("/docs/".length);
  const group = key.split("/")[0];
  const links = new Set([...(reading[key] ?? []), ...(reading[group] ?? [])]);
  const related = Array.from(links, slug => {
    const page = pages.get("/docs/" + slug);
    if (!page) throw new Error("Unknown related guide " + slug);
    return page;
  }).filter(page => ![path, previous, next].includes(page.href)).slice(0, 2);
  return { section: current.section, related };
}
