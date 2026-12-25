import {dashboardReturnTo} from "@/lib/auth/navigation";
import {githubMessage} from "@/lib/auth/github-messages";
import {googleMessage} from "@/lib/auth/google-messages";
import type { Metadata } from "next";
import LoginPage from "@/components/auth/login-page";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth/current-user";
import { userDestination } from "@/lib/auth/sessions";

export const metadata: Metadata = { title: "Sign up — Pollybase", robots: { index: false, follow: false } };

export default async function RegisterRoute({searchParams}:{searchParams:Promise<{next?:string;github?:string;google?:string}>}) {
  const params=await searchParams;
  const user = await currentUser();
  if (user) redirect(userDestination(user));
  return <LoginPage register returnTo={dashboardReturnTo(params.next)??undefined} initialMessage={googleMessage(params.google)||githubMessage(params.github)} />;
}
