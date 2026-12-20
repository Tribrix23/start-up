import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth/current-user";
import OnboardingSurvey from "@/components/auth/onboarding-survey";

export const metadata: Metadata = { title: "Welcome to Pollybase", robots: { index: false, follow: false } };

export default async function OnboardingPage() {
  const user = await currentUser();
  if (!user) redirect("/authenticate/login");
  if (user.goalAnswered && user.sourceAnswered) redirect(user.planSelected ? `/dashboard/${user.id}/cluster` : "/onboarding/pricing");
  return <OnboardingSurvey email={user.email} initialStep={user.goalAnswered ? "source" : "goal"} />;
}
