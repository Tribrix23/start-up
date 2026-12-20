import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth/current-user";
import OnboardingPricing from "@/components/auth/onboarding-pricing";

export const metadata: Metadata = { title: "Choose your plan — Pollybase", robots: { index: false, follow: false } };

export default async function OnboardingPricingPage() {
  const user = await currentUser();
  if (!user) redirect("/authenticate/login");
  if (!user.goalAnswered || !user.sourceAnswered) redirect("/onboarding");
  if (user.planSelected) redirect(`/dashboard/${user.id}/cluster`);
  return <OnboardingPricing email={user.email} />;
}
