import { loadPreferences } from '@/lib/auth/page-data';
import { notFound, redirect } from "next/navigation";
import DashboardShell from "@/components/dashboard/dashboard-shell";
import { isValidUserId } from "@/lib/dashboard/cluster-config";
import {requireDashboardUser} from "@/lib/auth/dashboard-access";
import { listClusters } from "@/lib/clusters/service";
import {DashboardReady} from "@/components/dashboard/dashboard-loading-gate";
import DashboardSessionBoundary from "@/components/dashboard/dashboard-session-boundary";
import PageTransition from "@/components/site/page-transition";

export default async function DashboardLayout({ children, params }: { children: React.ReactNode; params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  if (!isValidUserId(userId)) notFound();
  const user = await requireDashboardUser(userId);
  if (!user.goalAnswered || !user.sourceAnswered) redirect("/onboarding");
  if (!user.planSelected) redirect("/onboarding/pricing");
  const clusters = await listClusters();
  const preferences = await loadPreferences(userId);
  return <DashboardSessionBoundary userId={userId}><PageTransition><DashboardReady/><DashboardShell key={userId} userId={userId} profile={user} initialClusters={clusters} initialPreferences={preferences}>{children}</DashboardShell></PageTransition></DashboardSessionBoundary>;
}
