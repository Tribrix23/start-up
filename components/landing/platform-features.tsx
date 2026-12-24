"use client";

import { useState } from "react";
import { ArrowRight, ArrowsLeftRight, Check, Copy, Database, LockKey, ShieldCheck } from "@phosphor-icons/react";
import { agentNodeGroups, features, migrationRows } from "@/lib/landing/content";
import Topology from "./topology-diagram";
import FeatureMotion from "./feature-motion";
import motionStyles from "./feature-motion.module.css";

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
    <section
      id="platform"
      className="platform"
      aria-label="Platform capabilities"
    >
      <div className="feature-grid">
        <article className="feature-card topology-card">
          <div className="topology-copy">
            <div>
              <div className="card-heading">
                <Database size={20} />
                <h2>Cluster Topology</h2>
              </div>
              <p>
                Connect your databases and map their relationships. Configure{" "}
                <strong>routing, sharding, and replication</strong>{" "}
                from your cluster workspace.
              </p>
            </div>
            <ul className="check-list">
              <li>
                <Check size={15} />
                Connected database overview
              </li>
              <li>
                <Check size={15} />
                Table-level data policies
              </li>
              <li>
                <Check size={15} />
                Source and replica routing
              </li>
            </ul>
          </div>
          <Topology />
        </article>
        <article className="feature-card migration-card">
          <div>
            <div className="card-heading">
              <ArrowsLeftRight size={20} />
              <h2>Live Migrations</h2>
            </div>
            <p>
              Preflight schema checks, CDC capture, and guarded cutover.
            </p>
          </div>
          <div className="migration-visual">
            <div className="migration-heading">
              <span>SOURCE</span>
              <span>STATUS</span>
            </div>
            <div className="migration-queue">
              <div className="migration-track">
                {[...migrationRows, ...migrationRows.slice(0, 3)].map((row, index) => (
                  <div className="migration-row" key={`${row.source}-${index}`} aria-hidden={index >= migrationRows.length || undefined}>
                    <span><Database size={12} />{row.source}</span>
                    <span className={row.type}>
                      <i />
                      {row.source === "neon-eu" ? (
                        <>
                          <span className="sr-only">{row.status}</span>
                          <span className="migration-latency" aria-hidden="true">cdc </span>
                        </>
                      ) : row.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="migration-footnote">
              <ShieldCheck size={12} /> Guardrails at every step
            </div>
          </div>
        </article>
        <article className="feature-card agent-card">
          <div>
            <div className="card-heading">
              <LockKey size={20} />
              <h2>VPC Agents</h2>
            </div>
            <p>Run topology changes inside your private VPC over mTLS.</p>
          </div>
          <div className="agent-visual">
            <button
              className="command-pill"
              onClick={copyCommand}
              aria-label="Copy pollybase agent up command"
            >
              <span className="dollar">$</span> pollybase{" "}
              <span className="indigo">agent up</span>
              {copied ? <Check size={12} /> : <Copy size={12} />}
            </button>
            <span className="sr-only" role="status">
              {copied ? "Command copied" : ""}
            </span>
            <svg viewBox="0 0 230 112" fill="none" aria-hidden="true">
              <path
                d="M8 107C35 23 195 23 222 107M30 107C55 49 175 49 200 107M64 107C81 70 149 70 166 107M115 21V107M75 30L115 107M155 30L115 107M16 91H214M38 64H192"
                stroke="#DDE3ED"
              />
              <path
                d="M115 40V107"
                stroke="#C7C9F2"
                strokeDasharray="3 4"
              />
              {agentNodeGroups.map((group, index) => (
                <g className={`agent-nodes agent-nodes-${index}`} key={index}>
                  {group.map(([cx, cy], node) => (
                    <circle key={node} cx={cx} cy={cy} r={node === 1 ? 4 : 3} fill={node === 1 ? "#4F46E5" : "#667085"} />
                  ))}
                </g>
              ))}
            </svg>
            <div className="private-network">
              <span /> PRIVATE BY DESIGN
            </div>
          </div>
        </article>
        {features.map(({ icon: Icon, title, text, visual }, index) => (
          <button
            key={title}
            className={`feature-card compact-card ${motionStyles.card}`}
            onClick={() => showFeature(index)}
          >
            <div className="card-heading">
              <Icon size={19} />
              <h3>{title}</h3>
              <ArrowRight className="feature-arrow" size={14} />
            </div>
            <p>{text}</p>
            <FeatureMotion kind={visual} />
          </button>
        ))}
      </div>
    </section>
  );
}
