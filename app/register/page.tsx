import type { Metadata } from "next";
import LoginPage from "@/components/auth/login-page";

export const metadata: Metadata = { title: "Create your workspace — Pollybase", robots: { index: false, follow: false } };

export default function RegisterRoute() {
  return <LoginPage register />;
}
