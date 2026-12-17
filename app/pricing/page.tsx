import type { Metadata } from "next";
import PricingPage from "@/components/pricing/pricing-page";

export const metadata: Metadata = {
  title: "Polybase — Pricing",
  description: "Compare Polybase plans for database orchestration, replication, and migrations.",
};

export default function PricingRoute() {
  return <PricingPage />;
}
