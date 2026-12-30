import type { Metadata } from "next";
import PricingPage from "@/components/pricing/pricing-page";
import PageTransition from "@/components/site/page-transition";

export const metadata: Metadata = {
  alternates: { canonical: "/pricing" },
  title: "Pollybase — Pricing",
  description: "Compare Pollybase plans for database orchestration, replication, and migrations.",
};

export default function PricingRoute() {
  return <PageTransition><PricingPage /></PageTransition>;
}
