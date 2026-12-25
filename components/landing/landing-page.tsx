"use client";

import Image from "next/image";
import { ViewTransition } from "react";
import { Check, ShieldCheck } from "@phosphor-icons/react";
import awsWordmark from "@/public/providers/aws.svg";
import { useSiteActions } from "@/components/site/site-shell";
import { providerMarks } from "@/lib/landing/content";
import TopologyTransform from "./topology-transform";
import PlatformFeatures from "./platform-features";
import ClusterButton from "./cluster-button";

export default function LandingPage() {
  const { open, showFeature, user } = useSiteActions();
  return (
      <main className="main-container">
        <section className="hero">
          <ViewTransition name="auth-form" default="none" share={{ "auth-entry": "auth-entry-morph", "site-navigation": "site-heading-morph", default: "none" }}>
          <div className="hero-title">
            <h1>
              Unify your databases.
              <br />
              <span>Scale without lock-in.</span>
            </h1>
            <div className="hero-actions">
              <ClusterButton label={user?.fullName} onClick={() => open("start")} />
              <button className="button" onClick={() => open("docs")}>
                Documentation
              </button>
            </div>
          </div>
          </ViewTransition>
          <div className="hero-description">
            <p>
              Connect your PostgreSQL and MongoDB databases, or start with
              built-in PollyDB storage. Browse tables and records, map database
              relationships, and configure routing and data policies from
              one workspace.
            </p>
            <div className="hero-note">
              <Check size={14} /> Your infrastructure. Your data. Your rules.
            </div>
          </div>
        </section>

        <ViewTransition name="auth-illustration" default="none" share={{ "auth-entry": "auth-entry-morph", default: "none" }}><TopologyTransform /></ViewTransition>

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
