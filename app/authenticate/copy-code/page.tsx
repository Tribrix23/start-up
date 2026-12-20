import type { Metadata } from "next";
import CopyVerificationCode from "@/components/auth/copy-verification-code";

export const metadata: Metadata = { title: "Copy verification code — Pollybase", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function CopyCodePage() { return <CopyVerificationCode />; }
