import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth/current-user";
import { userDestination } from "@/lib/auth/sessions";

export const metadata: Metadata = { title: "Opening Pollybase", robots: { index: false, follow: false } };

export default async function WorkspaceLaunchPage() {
  const user = await currentUser();
  if (!user) redirect("/authenticate/login");
  const destination = userDestination(user);
  if (!destination.startsWith("/dashboard/")) redirect(destination);
  // The dashboard layout owns the animation for both entry and refresh.
  redirect(destination);
}
