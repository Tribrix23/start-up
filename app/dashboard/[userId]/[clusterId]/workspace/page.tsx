import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { currentUser } from "@/lib/auth/current-user";
import { isDevAuthBypassEnabled } from "@/lib/auth/dev-bypass";
import { listClusters } from "@/lib/clusters/service";
import ClusterWorkspace from "@/components/dashboard/cluster-workspace";

export const metadata: Metadata = { title: "Cluster workspace — Pollybase", robots: { index: false, follow: false } };

export default async function WorkspaceRoute({ params }: { params: Promise<{ userId: string; clusterId: string }> }) {
  const { userId, clusterId } = await params;
  if (!/^[a-zA-Z0-9][a-zA-Z0-9 _-]{0,62}$/.test(clusterId)) notFound();
  const user = await currentUser();
  if (!user || (user.id !== userId && !isDevAuthBypassEnabled())) notFound();
  const cluster=(await listClusters()).find(cluster=>cluster.name===clusterId||cluster.id===clusterId);
  if(!cluster)notFound();
  return <ClusterWorkspace userId={userId} clusterId={clusterId} clusterUUID={cluster.id} />;
}
