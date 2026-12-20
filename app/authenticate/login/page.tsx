import type { Metadata } from "next";
import LoginPage from "@/components/auth/login-page";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth/current-user";
import { userDestination } from "@/lib/auth/sessions";

export const metadata: Metadata = { title: "Sign in — Pollybase", robots: { index: false, follow: false } };

export default async function LoginRoute() {
  const user = await currentUser();
  if (user) {
    const destination = userDestination(user);
    redirect(destination.startsWith("/dashboard/") ? "/onboarding/launch" : destination);
  }
  return <LoginPage />;
}
