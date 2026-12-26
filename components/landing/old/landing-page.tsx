"use client";
import "./hero.css";

import LandingFinale from "../landing-finale";
import { ViewTransition } from "react";
import { Check } from "@phosphor-icons/react";
import { useSiteActions } from "@/components/site/site-shell";
import TopologyTransform from "./topology-transform";
import PlatformFeatures from "../platform-features";
import ClusterButton from "../cluster-button";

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

        <LandingFinale />
      </main>
  );
}

