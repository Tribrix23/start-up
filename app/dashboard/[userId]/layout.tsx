import { notFound, redirect } from "next/navigation";
import DashboardShell from "@/components/dashboard/dashboard-shell";
import { isValidUserId } from "@/lib/dashboard/cluster-config";
import { currentUser } from "@/lib/auth/current-user";
import { isDevAuthBypassEnabled } from "@/lib/auth/dev-bypass";
import { listClusters } from "@/lib/clusters/service";
import {DashboardReady} from "@/components/dashboard/dashboard-loading-gate";
import PageTransition from "@/components/site/page-transition";

export default async function DashboardLayout({ children, params }: { children: React.ReactNode; params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  if (!isValidUserId(userId)) notFound();
  const user = await currentUser();
  if (!user) redirect("/authenticate/login");
  if (user.id !== userId && !isDevAuthBypassEnabled()) notFound();
  if (!user.goalAnswered || !user.sourceAnswered) redirect("/onboarding");
  if (!user.planSelected) redirect("/onboarding/pricing");
  const clusters = await listClusters();
  return <PageTransition><DashboardReady/><DashboardShell key={userId} userId={userId} profile={user} initialClusters={clusters}>{children}</DashboardShell></PageTransition>;
}
