"use client";

import { useDashboard } from "./dashboard-shell";
import DashboardRouteSkeleton from "./dashboard-route-skeleton";

export default function DashboardPageLoading() {
  const { drafts, preferences } = useDashboard();
  return <DashboardRouteSkeleton sidebarOpen={preferences.sidebar === "Open"} clusterCount={drafts.length} />;
}
