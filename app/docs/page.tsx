import type { Metadata } from "next";
import DocsPage from "@/components/docs/docs-page";
import PageTransition from "@/components/site/page-transition";

export const metadata: Metadata = { title: "Documentation — Pollybase", description: "Pollybase guides, cluster setup, and framework integration references." };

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
