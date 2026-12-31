import type { Metadata } from "next";
import PublicOverview from "@/components/site/public-overview";

export const metadata: Metadata = {
  title: "Connect PostgreSQL and MongoDB — Pollybase",
  description: "Connect PostgreSQL, AWS RDS, Neon, Supabase, and MongoDB databases to Pollybase.",
  alternates: { canonical: "/product/connections" },
};

export default function ConnectionsPage() {
  return <PublicOverview path="/product/connections" category="Platform" name="Database connections" title="Connect PostgreSQL and MongoDB" emphasis="One workspace for your databases"
    description="Register PostgreSQL and MongoDB databases you already run. Connect AWS RDS, Neon, Supabase, or MongoDB Atlas using your provider’s connection details."
    points={["PostgreSQL and MongoDB adapters", "Certificate-verified TLS connections", "Connection checks and health information"]}
    sectionTitle="Connect without relocating your data."
    features={[
      { title: "Use your connection details", text: "Enter a provider connection URI or the host, port, database, and credentials. Network access must allow Pollybase to reach the database." },
      { id: "connection-security", title: "Verify before saving", text: "Pollybase checks authentication and connectivity over verified TLS. Credentials are encrypted when a verified connection is saved." },
      { title: "Manage the connection", text: "Inspect supported data, re-test connectivity, and organize registered databases within a cluster. Available operations depend on the database adapter." },
    ]}
    detailTitle="Your provider remains in control of the database."
    detail="For example, connect a staging database on Neon and a production database on Amazon RDS. Give each a distinct name and use a read-only role for inspection. Check the selected connection in Data Workspace before running a query. Disconnecting removes the saved registration and credentials. Your provider keeps hosting and billing for the database."
    related={[
      { href: "/product/pollydb", title: "Prefer built-in storage?", description: "Explore PollyDB partitions and tables." },
      { href: "/docs/getting-started/connect-database", title: "Connect your first database", description: "Choose an adapter, verify access and inspect the connection." },
    ]} />;
}
