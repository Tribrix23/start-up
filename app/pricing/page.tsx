import type { Metadata } from "next";
import PricingPage from "@/components/pricing/pricing-page";

export const metadata: Metadata = {
  title: "Pollybase — Pricing",
  description: "Compare Pollybase plans for database orchestration, replication, and migrations.",
};

export default function PricingRoute() {
  return <PricingPage />;
}
