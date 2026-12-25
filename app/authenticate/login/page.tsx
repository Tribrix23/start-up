import {githubMessage} from "@/lib/auth/github-messages";
import {googleMessage} from "@/lib/auth/google-messages";
import type { Metadata } from "next";
import LoginPage from "@/components/auth/login-page";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth/current-user";
import { userDestination } from "@/lib/auth/sessions";

export const metadata: Metadata = { title: "Sign in — Pollybase", robots: { index: false, follow: false } };

import {dashboardReturnTo} from "@/lib/auth/navigation";

export default async function LoginRoute({searchParams}:{searchParams:Promise<{next?:string|string[];github?:string;google?:string}>}) {
  const params=await searchParams;
  const returnTo=dashboardReturnTo(params.next);
  const user = await currentUser();
  if (user) {
    if(returnTo)redirect(returnTo);
    const destination = userDestination(user);
    redirect(destination.startsWith("/dashboard/") ? "/onboarding/launch" : destination);
  }
  return <LoginPage returnTo={returnTo??undefined} initialMessage={googleMessage(params.google)||githubMessage(params.github)} />;
}
