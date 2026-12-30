import type { Metadata } from "next";
import PublicOverview from "@/components/site/public-overview";

export const metadata: Metadata = {
  title: "Database Connections — Pollybase",
  description: "Connect PostgreSQL, AWS RDS, Neon, Supabase, and MongoDB databases to Pollybase.",
  alternates: { canonical: "/product/connections" },
};

export default function ConnectionsPage() {
  return <PublicOverview category="Platform" name="Database connections" title="Keep your databases." emphasis="Bring them into one workspace."
    description="Register PostgreSQL and MongoDB databases you already run. Connect AWS RDS, Neon, Supabase, or MongoDB Atlas using your provider’s connection details."
    points={["PostgreSQL and MongoDB adapters", "Certificate-verified TLS connections", "Connection checks and health information"]}
    sectionTitle="Connect without relocating your data."
    features={[
      { title: "Use your connection details", text: "Enter a provider connection URI or the host, port, database, and credentials. Network access must allow Pollybase to reach the database." },
      { id: "connection-security", title: "Verify before saving", text: "Pollybase checks authentication and connectivity over verified TLS. Credentials are encrypted when a verified connection is saved." },
      { title: "Manage the connection", text: "Inspect supported data, re-test connectivity, and organize registered databases within a cluster. Available operations depend on the database adapter." },
    ]}
    detailTitle="Your provider remains in control of the database."
    detail="Registering a connection does not create or move a provider database. Disconnecting removes the Pollybase registration and its saved credentials; it leaves the provider’s database intact. Your hosting provider continues to bill you for that infrastructure."
    related={[
      { href: "/product/pollydb", title: "Prefer built-in storage?", description: "Explore PollyDB partitions and tables." },
      { href: "/developers/sdk", title: "Connect your application", description: "Explore server-side clients and integrations." },
    ]} />;
}
