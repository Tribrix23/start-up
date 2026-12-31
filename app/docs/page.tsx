import type { Metadata } from "next";
import DocsPage from "@/components/docs/docs-page";
import PageTransition from "@/components/site/page-transition";

export const metadata: Metadata = { title: "Documentation — Pollybase", description: "Connect PostgreSQL or MongoDB, create a PollyDB partition and build a database-backed app with Pollybase SDKs, SQL examples and gateway API guides." };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { tab } = await searchParams;
  return (
    <PageTransition>
      <DocsPage initialTab={tab === "sdk" ? "sdk" : "agent"} />
    </PageTransition>
  );
}
