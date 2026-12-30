import type { Metadata } from "next";
import PublicOverview from "@/components/site/public-overview";

export const metadata: Metadata = {
  title: "PollyDB — Pollybase",
  description: "Built-in storage partitions for JSON records and typed PostgreSQL tables in Pollybase.",
  alternates: { canonical: "/product/pollydb" },
};

export default function PollyDBPage() {
  return <PublicOverview category="Platform" name="PollyDB" title="Built-in storage." emphasis="Ready for your application."
    description="Create named storage partitions for JSON records and typed PostgreSQL tables. Manage your data in Pollybase and access it through your cluster gateway."
    points={["JSON records and custom tables", "Capacity allocated per partition", "Scoped access through cluster keys"]}
    sectionTitle="From partition to application."
    features={[
      { title: "Allocate a partition", text: "Choose a name and capacity within your account’s available storage. Partitions inherit their cluster’s region." },
      { title: "Work with your data", text: "Create tables with typed columns, insert records, import CSV rows, and edit data in Data Workspace." },
      { title: "Connect your application", text: "Read tables with supported SQL queries or use the record API to create, retrieve, replace, and delete JSON documents." },
    ]}
    detailTitle="A clear storage allowance."
    detail="Partition allocations and private managed backups share your account’s storage allowance. Each partition enforces its own allocated capacity, so you can see how much space your application data has available."
    />;
}
