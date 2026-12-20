import ClusterPageTransition from "@/components/dashboard/cluster-page-transition";
import type { Metadata } from "next";
import NewClusterForm from "@/components/dashboard/new-cluster-form";

export const metadata: Metadata = { title: "Create a new cluster — Pollybase", robots: { index: false, follow: false } };

export default function NewClusterRoute() { return <ClusterPageTransition><NewClusterForm /></ClusterPageTransition>; }
