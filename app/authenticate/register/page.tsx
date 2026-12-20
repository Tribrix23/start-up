import type { Metadata } from "next";
import LoginPage from "@/components/auth/login-page";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth/current-user";
import { userDestination } from "@/lib/auth/sessions";

export const metadata: Metadata = { title: "Sign up — Pollybase", robots: { index: false, follow: false } };

export default async function RegisterRoute() {
  const user = await currentUser();
  if (user) redirect(userDestination(user));
  return <LoginPage register />;
}
