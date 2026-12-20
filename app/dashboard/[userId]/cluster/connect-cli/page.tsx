import ClusterPageTransition from "@/components/dashboard/cluster-page-transition";
import type { Metadata } from "next";
import CliConnectionPage from "@/components/dashboard/cli-connection-page";

export const metadata: Metadata = { title: "Connect via CLI — Pollybase", robots: { index: false, follow: false } };
export default function CliRoute() { return <ClusterPageTransition><CliConnectionPage /></ClusterPageTransition>; }
