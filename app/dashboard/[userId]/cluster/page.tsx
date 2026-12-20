import ClusterPageTransition from "@/components/dashboard/cluster-page-transition";
import type { Metadata } from "next";
import ClusterDashboard from "@/components/dashboard/cluster-dashboard";

export const metadata: Metadata = { title: "Your clusters — Pollybase" };

export default async function ClusterRoute({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  return <ClusterPageTransition><ClusterDashboard userId={userId} /></ClusterPageTransition>;
}
