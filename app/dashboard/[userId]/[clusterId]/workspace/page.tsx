import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ClusterWorkspace from "@/components/dashboard/cluster-workspace";

export const metadata: Metadata = { title: "Cluster workspace — Pollybase", robots: { index: false, follow: false } };

export default async function WorkspaceRoute({ params }: { params: Promise<{ userId: string; clusterId: string }> }) {
  const { userId, clusterId } = await params;
  if (!/^[a-zA-Z0-9][a-zA-Z0-9 _-]{0,62}$/.test(clusterId)) notFound();
  return <ClusterWorkspace userId={userId} clusterId={clusterId} />;
}
