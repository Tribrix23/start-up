export const concepts = {
  clusters: {
    title: "Clusters",
    href: "/docs/core-concepts/clusters",
    description:
      "A cluster is the workspace for one project’s database connections, access keys, and policies. Your application reaches that workspace through one endpoint.",
  },
  pollydb: {
    title: "PollyDB",
    href: "/docs/core-concepts/pollydb",
    description:
      "PollyDB is storage you can create inside Pollybase. A named partition gives your project a place to keep JSON records and tables without setting up a separate provider account.",
  },
  databases: {
    title: "Databases",
    href: "/docs/core-concepts/databases",
    description:
      "A database connection tells Pollybase where to find your data and which credentials to use. One cluster can hold several connections, even when their tables have the same name.",
  },
  topology: {
    title: "Topology",
    href: "/docs/core-concepts/topology",
    description:
      "Topology is a map of your cluster. It shows which databases participate in a policy and, when direction matters, which one sends data and which ones receive it.",
  },
  policies: {
    title: "Policies",
    href: "/docs/core-concepts/policies",
    description:
      "A policy describes how Pollybase should place data or route requests. Start with a question about one table. Do you want to split its rows, keep a copy, or change where reads go?",
  },
  storage: {
    title: "Storage partitions",
    href: "/docs/core-concepts/storage-partitions",
    description:
      "A PollyDB partition reserves part of your account’s storage for a named database. The space you reserve and the space your records use are two different numbers.",
  },
};

export type Concept = keyof typeof concepts;
export function conceptMetadata(key: Concept) {
  const { title, description } = concepts[key];
  return { title: title + " — Core concepts — Pollybase Docs", description };
}
