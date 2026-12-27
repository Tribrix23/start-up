import type { Metadata } from "next";
import { notFound,redirect } from "next/navigation";
import {requireDashboardUser} from "@/lib/auth/dashboard-access";
import { listClusters } from "@/lib/clusters/service";
import ClusterWorkspace from "@/components/dashboard/cluster-workspace";
import {resolveCluster} from "@/lib/dashboard/cluster-config";

export const metadata: Metadata = { title: "Cluster workspace — Pollybase", robots: { index: false, follow: false } };

export default async function WorkspaceRoute({ params }: { params: Promise<{ userId: string; clusterId: string }> }) {
  const { userId, clusterId } = await params;
  if (!/^[a-zA-Z0-9][a-zA-Z0-9 _-]{0,62}$/.test(clusterId)) notFound();
  await requireDashboardUser(userId);
  const cluster=resolveCluster(await listClusters(),clusterId);
  if(!cluster)redirect("/access-denied");
  return <ClusterWorkspace key={userId+":"+cluster.id} userId={userId} clusterId={cluster.id} clusterUUID={cluster.id} />;
}
