"use client";

import { useState } from "react";
import { ArrowClockwise, Check, Database, Stack } from "@phosphor-icons/react";
import s from "./setup-preview.module.css";

const previews = {
  cluster: {
    title: "New cluster",
    fields: [
      ["Name", "notes-demo"],
      ["Plan", "Developer"],
      ["Region", "Auto"],
      ["Password", "••••••••••••"],
    ],
    result: "notes-demo",
    status: "Cluster created",
    caption: "Your new workspace is ready. You can now connect a database.",
  },
  pollydb: {
    title: "PollyDB partition",
    fields: [
      ["Cluster", "notes-demo"],
      ["Partition", "notes"],
      ["Region", "Inherited"],
      ["Size", "Plan minimum"],
    ],
    result: "notes",
    status: "Partition created",
    caption: "Create partition reserves storage from your plan in the cluster’s region.",
  },
  postgres: {
    title: "PostgreSQL",
    fields: [
      ["Cluster", "notes-demo"],
      ["Display name", "notes"],
      ["Connection URI", "••••••••••••"],
      ["Test connection", "Verified"],
    ],
    result: "notes",
    status: "Database saved",
    caption: "Test connection verifies the details. Save database adds the connection to your cluster.",
  },
};

function Illustration({ cluster }: { cluster: boolean }) {
  return (
    <svg aria-hidden="true" className={s.art} viewBox="0 0 150 120" fill="none">
      <ellipse cx="75" cy="98" rx="64" ry="18" fill="#e2e1ff" opacity=".62" />
      <ellipse cx="75" cy="98" rx="51" ry="12" fill="#c8c5ff" opacity=".7" />
      {cluster
        ? [2, 1, 0].map((i) => (
            <g key={i} transform={"translate(0 " + i * 18 + ")"}>
              <g className={s.layer}>
                <path
                  d="M18 32v10q0 4 6 7l43 22q8 4 16 0l43-22q6-3 6-7V32"
                  fill={i ? "#5443db" : "#d9daff"}
                  stroke={i ? "#4338ca" : "#b9bcff"}
                />
                <path d="M75 72V49l57-17v10q0 4-6 7L83 71q-4 2-8 2" fill="#251986" opacity=".14" />
                <path
                  d="M24 26 67 5q8-4 16 0l43 21q12 6 0 12L83 60q-8 4-16 0L24 38q-12-6 0-12Z"
                  fill={i ? "#887dff" : "white"}
                  stroke={i ? "#b5afff" : "#b8b5fb"}
                />
                {i ? (
                  <path
                    d="m94 58 3-1.5m4-2 3-1.5m4-2 3-1.5"
                    stroke="white"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                ) : (
                  <image href="/pollybase-symbol-transparent.png" x="42" y="-1" width="66" height="66" />
                )}
              </g>
            </g>
          ))
        : [2, 1, 0].map((i) => (
            <g key={i} transform={"translate(0 " + i * 24 + ")"}>
              <g className={s.layer}>
                <path d="M30 26v21a45 14 0 0 0 90 0V26" fill={i ? "#5c50e6" : "#ececff"} stroke="#aaa6ff" />
                <path d="M94 33v25q26-3 26-11V26" fill="#29218e" opacity=".14" />
                <ellipse cx="75" cy="26" rx="45" ry="14" fill={i ? "#9e96ff" : "#fff"} stroke="#aaa6ff" />
                <path
                  d="M43 41l5 1.5"
                  stroke={i ? "#fff" : "#7164ff"}
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </g>
            </g>
          ))}
    </svg>
  );
}

export default function SetupPreview({ mode }: { mode: "cluster" | "database" }) {
  const [provider, setProvider] = useState<"pollydb" | "postgres">("pollydb");
  const [replay, setReplay] = useState(0);
  const cluster = mode === "cluster";
  const preview = previews[cluster ? "cluster" : provider];
  return (
    <figure className={s.preview} aria-label="Animated setup example">
      <div className={s.bar}>
        {cluster ? (
          <span>Setup preview</span>
        ) : (
          <div role="group" aria-label="Example provider">
            <button
              type="button"
              aria-pressed={provider === "pollydb"}
              onClick={() => setProvider("pollydb")}
            >
              PollyDB
            </button>
            <button
              type="button"
              aria-pressed={provider === "postgres"}
              onClick={() => setProvider("postgres")}
            >
              PostgreSQL
            </button>
          </div>
        )}
        <button className={s.replay} type="button" onClick={() => setReplay((n) => n + 1)}>
          <ArrowClockwise size={15} />
          Replay
        </button>
      </div>
      <div className={s.scene} key={provider + replay}>
        <div className={s.form}>
          <strong>
            {cluster ? <Stack size={17} weight="duotone" /> : <Database size={17} weight="duotone" />}
            {preview.title}
          </strong>
          <dl>
            {preview.fields.map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <svg className={s.wire} viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 12H100" stroke="#c3c3fa" strokeWidth="2" />
          <path
            className={s.packet}
            d="M0 12H100"
            pathLength="100"
            stroke="#6554ff"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="m87 6 7 6-7 6"
            stroke="#7061ed"
            fill="none"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <div className={s.result}>
          <Illustration cluster={cluster} />
          <div>
            <strong>{preview.result}</strong>
            <span>
              <Check size={13} weight="bold" />
              {preview.status}
            </span>
          </div>
        </div>
      </div>
      <figcaption>{preview.caption}</figcaption>
    </figure>
  );
}
