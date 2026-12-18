import type { Metadata } from "next";
import ForgotPasswordPage from "@/components/auth/forgot-password-page";

export const metadata: Metadata = {
  title: "Forgot your password? — Pollybase",
  robots: { index: false, follow: false },
};

export default function ForgotPasswordRoute() {
  return <ForgotPasswordPage />;
}
