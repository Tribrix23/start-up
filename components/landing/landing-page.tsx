"use client";

import Image from "next/image";
import { Check, ShieldCheck } from "@phosphor-icons/react";
import awsWordmark from "@/public/providers/aws.svg";
import { useSiteActions } from "@/components/site/site-shell";
import { providerMarks } from "@/lib/landing/content";
import TopologyTransform from "./topology-transform";
import PlatformFeatures from "./platform-features";
import ClusterButton from "./cluster-button";

export default function LandingPage() {
  const { open, showFeature } = useSiteActions();
  return (
      <main className="main-container">
        <section className="hero">
          <div className="hero-title">
            <h1>
              Unify your databases.
              <br />
              <span>Scale without lock-in.</span>
            </h1>
            <div className="hero-actions">
              <ClusterButton onClick={() => open("start")} />
              <button className="button" onClick={() => open("docs")}>
                Documentation
              </button>
            </div>
          </div>
          <div className="hero-description">
            <p>
              Connect existing PostgreSQL, MySQL, MongoDB, and analytical
              engines across RDS, Neon, Supabase, and Atlas. Configure
              RAID-inspired sharding, live migrations, and federated SQL from
              one control plane.
            </p>
            <div className="hero-note">
              <Check size={14} /> Your infrastructure. Your data. Your rules.
            </div>
          </div>
        </section>

        <TopologyTransform />

        <PlatformFeatures showFeature={showFeature} onOpenDocs={() => open("docs")} />

        <section
          className="compatibility"
          aria-label="Compatible infrastructure"
        >
          <span>Works with the stack you already trust</span>
          <div className="provider-list">
            {providerMarks.map(({ slug, name }) => (
              <span key={slug}>
                <Image src={`/providers/${slug}.svg`} alt="" width={25} height={25} />
                {name}
              </span>
            ))}
            <span>
              <Image
                className="aws-wordmark"
                src={awsWordmark}
                alt="AWS"
                width={44}
                height={31}
                unoptimized
              />
            </span>
          </div>
          <div className="compatibility-note">
            <ShieldCheck size={14} /> Connect your providers. Keep your
            infrastructure.
          </div>
        </section>
        <section className="bottom-cta">
          <div>
            <span className="cta-label">BUILT FOR YOUR NEXT CHAPTER</span>
            <h2>More possibility. Less infrastructure friction.</h2>
          </div>
        </section>
      </main>
  );
}
