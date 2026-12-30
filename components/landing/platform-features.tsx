"use client";

import { useRef, useState } from "react";
import FeatureFilm from "./feature-film";
import film from "./feature-film.module.css";
import { ArrowsLeftRight, Check, Copy, Graph, LockKey, PlayCircle, Terminal } from "@phosphor-icons/react";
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
  onOpenDocs: () => void;
};

export default function PlatformFeatures({ onOpenDocs }: PlatformFeaturesProps) {
  const [copied, setCopied] = useState(false);

  const activeFilm = useRef<AbortController | null>(null);
  const cards = features.map(({ icon: Icon, title, text, visual }) => (
    <FeatureFilm key={visual} kind={visual} activeRef={activeFilm}>
      <SpotlightCard {...light} className={s.card + " " + s.small}>
        <>
          <h3>
            <Icon />
            <button type="button" aria-label={title + " — play 8-second demo"}>
              {title}
              <PlayCircle size={18} />
            </button>
          </h3>
          <p>{text}</p>
          <FeatureMotion kind={visual} />
        </>
      </SpotlightCard>
    </FeatureFilm>
  ));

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
        <div className={film.deck}>
          <div className={film.pair}>{cards.slice(0, 2)}</div>
          <div className={film.pair}>{cards.slice(2)}</div>
        </div>
      </div>
    </section>
  );
}
