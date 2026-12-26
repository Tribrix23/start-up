import Link from "next/link";
import { GuidePage } from "@/components/docs/getting-started";
import { Demo } from "@/components/docs/resource-demo";
import { TermFinder } from "@/components/docs/term-finder";
import s from "@/components/docs/resource-guide.module.css";
import { resources, guideMetadata } from "@/lib/docs/resources";

const page = resources.glossary;
export const metadata = guideMetadata(page);

const groups = [
  {
    id: "workspace",
    title: "Workspace and connections",
    href: "/docs/getting-started/how-it-works",
    guide: "How Pollybase works",
    terms: [
      [
        "Cluster",
        "A workspace for one project’s connections, settings and policies. A staging cluster can have a separate endpoint from production.",
      ],
      [
        "Cluster ID",
        "The permanent identifier of a cluster. Its display name can change while the ID stays the same.",
      ],
      [
        "Database ID",
        "The identifier for a registered database. Include it when selecting a specific copy of a table such as demo_notes.",
      ],
      ["Endpoint", "The base URL an application uses to reach a cluster. Copy it from Connect."],
      [
        "Gateway",
        "The service that receives a request, checks access and sends the operation to its destination.",
      ],
      [
        "PollyDB",
        "Built-in storage that you can allocate from your account when you want to start without an external provider.",
      ],
      [
        "Provider",
        "The service hosting a database. Two connections can belong to the same provider and point to different databases.",
      ],
      [
        "Topology",
        "A map of databases and policy relationships in a cluster. Check Policies for the deployment state of each table.",
      ],
    ],
  },
  {
    id: "data",
    title: "Tables and records",
    href: "/docs/api-reference/table-api",
    guide: "Table API",
    terms: [
      [
        "Collection",
        "A logical group of records accessed through a collection ID. A sharded table can appear as a collection in the catalog.",
      ],
      [
        "Cursor",
        "A continuation value returned with a page of results. Pass it back with the same query to request the next page.",
      ],
      [
        "Foreign key",
        "A column or group of columns referencing a key in another table. An item’s category_id can refer to a category.",
      ],
      [
        "Partition key",
        "The value used to place a record. Items grouped by category can use category_id to stay together.",
      ],
      [
        "Primary key",
        "The column or combination of columns that identifies one row. An item ID distinguishes two items with the same title.",
      ],
      [
        "Schema",
        "A namespace that groups database objects. In public.items, public is the schema and items is the table.",
      ],
      [
        "Version",
        "A marker for the state of a record. A conditional edit can detect that someone saved another change first.",
      ],
    ],
  },
  {
    id: "placement",
    title: "Placement and recovery",
    href: "/docs/core-concepts/policies",
    guide: "Policies",
    terms: [
      [
        "Backup",
        "A retained recovery copy. A restore test shows which data you can recover and how long it takes.",
      ],
      [
        "Colocation",
        "Placing related rows on the same shard owners. A category and its items can move together.",
      ],
      [
        "Policy",
        "A set of rules for how Pollybase places, copies or routes data. A deployment applies a table policy to selected tables.",
      ],
      [
        "Rebalancing",
        "Redistributing records when the intended shard owners change. A move can temporarily leave extra physical copies.",
      ],
      [
        "Replica",
        "A copy of source data kept up to date by replication. A delayed replica can return an older value.",
      ],
      [
        "Replication lag",
        "How far a destination trails its source. An unavailable lag measurement leaves the delay unknown.",
      ],
      [
        "Routing",
        "Choosing the destination for a request. A read that needs the latest write may need the source.",
      ],
      [
        "Shard",
        "A destination holding part of a logical data set. A table can span multiple shards while keeping one logical name.",
      ],
      [
        "Snapshot",
        "A point-in-time copy. A periodically refreshed snapshot reflects the last successful refresh.",
      ],
    ],
  },
  {
    id: "runtime",
    title: "Access and capacity",
    href: "/docs/monitoring/usage-and-limits",
    guide: "Usage and limits",
    terms: [
      [
        "API key",
        "A credential used by a service to call the cluster gateway. Keep it on the application server.",
      ],
      [
        "Concurrency",
        "The number of operations running at the same time. Two simultaneous reads use two active request slots.",
      ],
      [
        "Connection pool",
        "Database connections kept available for reuse. An idle connection can still occupy a reserved slot.",
      ],
      [
        "Idempotency key",
        "A value that identifies one logical operation across supported retries. A different operation needs a different key.",
      ],
      [
        "Latency",
        "Elapsed time for an operation. A database probe measures a different interval from a full page load.",
      ],
      [
        "Probe",
        "A small check that samples a connection’s health. A failed probe can leave a gap on the latency chart.",
      ],
      [
        "Request ID",
        "An identifier for tracing a particular request. Use it to look up a matching gateway event.",
      ],
      [
        "Scope",
        "A permission attached to a credential. The gateway:read scope allows discovery and reads.",
      ],
      [
        "Storage partition",
        "Capacity reserved for PollyDB. The partition size includes both stored data and room for growth.",
      ],
    ],
  },
] as const;

export default function Page() {
  const entries = groups.map((group) => ({
    ...group,
    terms: group.terms.map(([name, meaning]) => ({
      name,
      meaning,
      id: name.toLowerCase().replaceAll(" ", "-"),
    })),
  }));
  const terms = entries
    .flatMap((group) => group.terms.map(({ id, name }) => ({ id, name })))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
  return (
    <GuidePage
      page={page}
      illustration={<TermFinder terms={terms} />}
      sections={entries.map(({ id, title, terms, href, guide }) => ({
        id,
        title,
        body: (
          <>
            {id === "data" && <Demo scene="keys" />}
            {terms.map((term) => (
              <p className={s.term} key={term.id} id={term.id} tabIndex={-1}>
                <strong>{term.name}</strong> {term.meaning}
              </p>
            ))}
            <p>
              Related guide · <Link href={href}>{guide}</Link>
            </p>
          </>
        ),
      }))}
    />
  );
}
