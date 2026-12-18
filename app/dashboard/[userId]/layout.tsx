import { notFound } from "next/navigation";
import DashboardShell from "@/components/dashboard/dashboard-shell";
import { isValidUserId } from "@/lib/dashboard/cluster-config";

export default async function DashboardLayout({ children, params }: { children: React.ReactNode; params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  if (!isValidUserId(userId)) notFound();
  return <DashboardShell key={userId} userId={userId}>{children}</DashboardShell>;
}
