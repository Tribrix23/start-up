"use client";

import { useState } from "react";
import {
  ArrowClockwise,
  Check,
  Warning,
  Package,
  Code,
  TerminalWindow,
  DeviceMobile,
  Database,
  HardDrives,
  Key,
  ListBullets,
  Timer,
  UserCircle,
  FileText,
  ShieldCheck,
  BracketsCurly,
} from "@phosphor-icons/react";
import style from "./concept-preview.module.css";
import s from "./sdk-guide.module.css";

const icons = {
  app: DeviceMobile,
  server: HardDrives,
  table: Database,
  key: Key,
  code: Code,
  cli: TerminalWindow,
  package: Package,
  rows: ListBullets,
  clock: Timer,
  user: UserCircle,
  file: FileText,
  verify: ShieldCheck,
  json: BracketsCurly,
  ok: Check,
  alert: Warning,
};
type Stage = [keyof typeof icons, string];
export type Example = { label: string; steps: [Stage, Stage, Stage]; result: string; caption: string };

export default function SdkFlow({ examples }: { examples: Example[] }) {
  const [selection, setSelection] = useState(0);
  const [run, setRun] = useState(0);
  const { steps, result, caption } = examples[selection];
  const caution = steps[2][0] === "alert";
  return (
    <figure className={style.figure} aria-label="Interactive SDK example">
      <div role="group" className={style.controls} aria-label="Choose a scenario">
        {examples.map(({ label }, i) => (
          <button
            key={label}
            type="button"
            aria-pressed={selection === i}
            onClick={() => {
              setSelection(i);
              setRun((v) => v + 1);
            }}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          className={style.replay}
          aria-label="Replay animation"
          title="Replay animation"
          onClick={() => setRun((v) => v + 1)}
        >
          <ArrowClockwise size={17} />
        </button>
      </div>
      <div key={run} className={style.canvas}>
        <div className={s.scene}>
          <svg aria-hidden="true" viewBox="0 0 450 82" preserveAspectRatio="none" className={s.wires}>
            {[75, 225].map((x, i) => (
              <g key={x} strokeLinecap="round" fill="none">
                <path d={`M${x} 41h150`} stroke="#bbb9fa" strokeWidth="1.4" />
                <path
                  d={`M${x} 41h150`}
                  stroke="#5145e5"
                  strokeWidth="3.5"
                  pathLength="100"
                  className={style.packet}
                  style={{ animationDelay: i * 0.85 + 0.12 + "s" }}
                />
                <path d={`M${x + 71} 36l6 5-6 5`} stroke="#7169ea" strokeWidth="1.8" />
              </g>
            ))}
          </svg>
          {steps.map(([icon, name], i) => {
            const Icon = icons[icon];
            return (
              <div className={s.stage} key={i}>
                <div className={style.lift} style={{ animationDelay: i * 0.85 + "s" }}>
                  <div
                    className={s.tile}
                    data-tone={i === 2 ? (caution ? "amber" : "green") : i === 1 ? "purple" : "navy"}
                  >
                    <Icon size={29} weight="duotone" aria-hidden />
                  </div>
                </div>
                <span>{name}</span>
              </div>
            );
          })}
          <div className={s.result} data-warning={caution}>
            <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
              <circle cx="9" cy="9" r="8" fill="currentColor" opacity=".12" />
              <path
                className={s.draw}
                pathLength={1}
                strokeWidth="1.8"
                d={caution ? "M9 5v5m0 3v.1" : "M5 9l3 3 5-6"}
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {result}
          </div>
        </div>
      </div>
      <figcaption aria-live="polite">{caption}</figcaption>
    </figure>
  );
}
