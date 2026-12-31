import type { Metadata } from "next";
import PublicOverview from "@/components/site/public-overview";

export const metadata: Metadata = {
  title: "PollyDB | PostgreSQL tables and JSON storage — Pollybase",
  description: "Create a PollyDB partition in your cluster region. Store JSON by key, import CSV into PostgreSQL tables and query rows through the Pollybase gateway.",
  alternates: { canonical: "/product/pollydb" },
};

export default function PollyDBPage() {
  return <PublicOverview path="/product/pollydb" category="Platform" name="PollyDB" title="PollyDB storage" emphasis="PostgreSQL tables and JSON records"
    description="Create named storage partitions for JSON records and typed PostgreSQL tables. Manage your data in Pollybase and access it through your cluster gateway."
    points={["JSON records and custom tables", "Capacity allocated per partition", "Scoped access through cluster keys"]}
    sectionTitle="How to store data in PollyDB"
    features={[
      { title: "Allocate a partition", text: "Choose a name and capacity within your account’s available storage. Partitions inherit their cluster’s region." },
      { title: "Work with your data", text: "Create tables with typed columns, insert records, import CSV rows, and edit data in Data Workspace." },
      { title: "Connect your application", text: "Read tables with supported SQL queries or use the record API to create, retrieve, replace, and delete JSON documents." },
    ]}
    detailTitle="When should you use a table or a JSON record?"
    detail="Save a user’s editor preferences as one JSON record when you always load them together. For a searchable list of notes, use a table with a stable ID and a text title. Both can live in the same partition. Partition allocations and private managed backups share your account’s storage allowance."
    related={[
      { href: "/docs/core-concepts/pollydb", title: "Create a PollyDB partition", description: "Store editor settings by key and build a notes table." },
      { href: "/docs/data-management/import-and-export", title: "Import a CSV file", description: "Match columns and check the imported rows in Data Workspace." },
    ]} />;
}
