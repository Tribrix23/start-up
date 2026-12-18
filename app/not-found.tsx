import type { Metadata } from "next";
import NotFoundPage from "@/components/site/not-found-page";

export const metadata: Metadata = { title: "Page not found — Pollybase", robots: { index: false, follow: false } };

export default function NotFound() {
  return <NotFoundPage />;
}
