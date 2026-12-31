import type { Metadata } from "next";
import { headers } from "next/headers";
import LandingPage from "@/components/landing/landing-page";
import PageTransition from "@/components/site/page-transition";
import { homepageStructuredData, siteName } from "@/lib/site-metadata";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName, url: "/" },
};

const jsonLd = JSON.stringify(homepageStructuredData).replace(/</g, "\\u003c");

export default async function Home() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <>
      <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <PageTransition><LandingPage /></PageTransition>
    </>
  );
}
