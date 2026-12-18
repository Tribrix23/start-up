import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AccountSettingsPage from "@/components/dashboard/account-settings-page";
import { isValidUserId } from "@/lib/dashboard/cluster-config";

export const metadata: Metadata = {
  title: "Account Settings — Pollybase",
  description: "Manage your Pollybase account preferences, connections, and dashboard experience.",
};

export default async function AccountRoute({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  if (!isValidUserId(userId)) notFound();
  return <AccountSettingsPage userId={userId} />;
}
