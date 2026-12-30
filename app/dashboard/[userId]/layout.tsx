import { loadPreferences } from '@/lib/auth/page-data';
import { notFound, redirect } from "next/navigation";
import DashboardShell from "@/components/dashboard/dashboard-shell";
import { isValidUserId } from "@/lib/dashboard/cluster-config";
import {requireDashboardUser} from "@/lib/auth/dashboard-access";
import { loadClusterDashboard } from "@/lib/clusters/service";
import {ClusterServiceUnavailableError} from "@/lib/clusters/service-error";
import ClusterServiceUnavailable from "@/components/dashboard/cluster-service-unavailable";
import {DashboardReady} from "@/components/dashboard/dashboard-loading-gate";
import DashboardSessionBoundary from "@/components/dashboard/dashboard-session-boundary";
import PageTransition from "@/components/site/page-transition";

export default async function DashboardLayout({ children, params }: { children: React.ReactNode; params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  if (!isValidUserId(userId)) notFound();
  const user = await requireDashboardUser(userId);
  if (!user.goalAnswered || !user.sourceAnswered) redirect("/onboarding");
  if (!user.planSelected) redirect("/onboarding/pricing");
  let dashboard:Awaited<ReturnType<typeof loadClusterDashboard>>;
  let preferences:Awaited<ReturnType<typeof loadPreferences>>;
  try {
    [dashboard,preferences] = await Promise.all([loadClusterDashboard(),loadPreferences(userId)]);
  } catch(error) {
    if(!(error instanceof ClusterServiceUnavailableError)) throw error;
    return <DashboardSessionBoundary userId={userId}><PageTransition><DashboardReady/><ClusterServiceUnavailable/></PageTransition></DashboardSessionBoundary>;
  }
  const {avatarUrls, ...initialPreferences} = preferences;
  return <DashboardSessionBoundary userId={userId}><PageTransition><DashboardReady/><DashboardShell key={userId} userId={userId} profile={user} avatarUrls={avatarUrls} accountPlan={dashboard.accountPlan} initialClusters={dashboard.clusters} initialPreferences={initialPreferences}>{children}</DashboardShell></PageTransition></DashboardSessionBoundary>;
}
