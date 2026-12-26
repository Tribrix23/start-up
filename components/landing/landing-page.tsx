"use client";

import { useSiteActions } from "@/components/site/site-shell";
import ClusterHero from "./cluster-hero";
import PlatformFeatures from "./platform-features";
import LandingFinale from "./landing-finale";

export default function LandingPage() {
  const { open, showFeature } = useSiteActions();
  return (
    <main className="main-container">
      <ClusterHero />
      <PlatformFeatures showFeature={showFeature} onOpenDocs={() => open("docs")} />
      <LandingFinale />
    </main>
  );
}
