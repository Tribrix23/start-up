"use client";

import { useState } from "react";
import { ArrowUpRight, ArrowsLeftRight, Check, Copy, Graph, LockKey, Terminal } from "@phosphor-icons/react";
import { features, migrationRows } from "@/lib/landing/content";
import Topology from "./topology-diagram";
import FeatureMotion, { GlobeGrid } from "./feature-motion";
import SpotlightCard from "./react-bits/SpotlightCard";
import s from "./feature-motion.module.css";

const light = {
  theme: "light",
  spotlightColor: "#7363ff",
  intensity: 0.36,
  borderGlow: 0.96,
  proximity: 48,
  smoothing: 0.45,
} as const;

type PlatformFeaturesProps = {
  showFeature: (index: number) => void;
  onOpenDocs: () => void;
};

export default function PlatformFeatures({ showFeature, onOpenDocs }: PlatformFeaturesProps) {
  const [copied, setCopied] = useState(false);
  async function copyCommand() {
    try {
      await navigator.clipboard.writeText("pollybase agent up");
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onOpenDocs();
    }
  }

  return (
    <section id="platform" className={s.platform} aria-labelledby="platform-heading">
      <div className={s.intro}>
        <div className={s.kicker}>
          <i />
          Platform
        </div>
        <h2 id="platform-heading">
          Your cluster, <span>from every angle.</span>
        </h2>
      </div>
      <div className={s.grid}>
        <SpotlightCard {...light} className={s.card + " " + s.wide}>
          <>
            <h3>
              <Graph />
              Cluster Topology
            </h3>
            <p>Map your databases and see how each policy changes the flow of data.</p>
            <Topology />
          </>
        </SpotlightCard>
        <SpotlightCard {...light} className={s.card}>
          <>
            <h3>
              <ArrowsLeftRight />
              Live Migrations
            </h3>
            <p>Check schemas and capture ongoing changes before you switch databases.</p>
            <div className={s.migration} aria-label="Example migration statuses">
              <div className={s.columns}>
                <span>Source</span>Status
              </div>
              <div className={s.queue}>
                <div className={s.track}>
                  {[...migrationRows, ...migrationRows.slice(0, 3)].map((row, index) => (
                    <div
                      className={s.row}
                      key={index}
                      aria-hidden={index >= migrationRows.length || undefined}
                    >
                      <span>
                        <i />
                        {row.source}
                      </span>
                      <span className={s[row.type]}>{row.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        </SpotlightCard>
        <SpotlightCard {...light} className={s.card}>
          <>
            <h3>
              <LockKey />
              VPC Agents
            </h3>
            <p>Run topology changes inside your private network over mutual TLS.</p>
            <div className={s.agent}>
              <button onClick={copyCommand} aria-label="Copy pollybase agent up command">
                <Terminal size={15} /> pollybase agent up
                {copied ? <Check size={14} color="#008959" /> : <Copy size={14} />}
              </button>
              <span className="sr-only" role="status">
                {copied ? "Command copied" : ""}
              </span>
              <GlobeGrid />
            </div>
          </>
        </SpotlightCard>
        {features.map(({ icon: Icon, title, text, visual }, index) => (
          <SpotlightCard {...light} key={title} className={s.card + " " + s.small}>
            <>
              <h3>
                <Icon />
                <button onClick={() => showFeature(index)}>
                  {title}
                  <ArrowUpRight size={15} />
                </button>
              </h3>
              <p>{text}</p>
              <FeatureMotion kind={visual} />
            </>
          </SpotlightCard>
        ))}
      </div>
    </section>
  );
}
