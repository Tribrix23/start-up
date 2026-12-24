import type { Metadata } from "next";
import DocsPage from "@/components/docs/docs-page";

export const metadata: Metadata = {
  title: "Documentation — Pollybase",
  description: "Pollybase guides, cluster setup, and framework integration references.",
};

export default function Page() {
  return <DocsPage />;
}
