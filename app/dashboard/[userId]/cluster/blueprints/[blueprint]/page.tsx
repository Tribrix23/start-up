import ClusterPageTransition from "@/components/dashboard/cluster-page-transition";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import NewClusterForm from "@/components/dashboard/new-cluster-form";
import { blueprints } from "@/lib/dashboard/blueprints";

type Props = { params: Promise<{ userId: string; blueprint: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { blueprint } = await params;
  const preset = blueprints.find(item => item.slug === blueprint);
  return { title: `${preset?.name ?? "Blueprint not found"} — Pollybase`, robots: { index: false, follow: false } };
}

export default async function BlueprintRoute({ params }: Props) {
  const { blueprint } = await params;
  const preset = blueprints.find(item => item.slug === blueprint);
  if (!preset) notFound();
  return <ClusterPageTransition><NewClusterForm key={preset.slug} blueprint={preset} /></ClusterPageTransition>;
}
