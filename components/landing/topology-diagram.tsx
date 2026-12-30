import Image from "next/image";
import symbol from "@/public/pollybase-symbol-transparent.png";
import { useState } from "react";
import s from "./feature-motion.module.css";

const modes = [
  {
    title: "Routing",
    detail: "Send reads to a replica and writes to the primary.",
    labels: ["Writes", "Reads", "Standby"],
  },
  {
    title: "Sharding",
    detail: "Distribute rows by key across three databases.",
    labels: ["Shard 01", "Shard 02", "Shard 03"],
  },
  {
    title: "Replication",
    detail: "Copy changes from the source to two replicas.",
    labels: ["Source", "Replica 1", "Replica 2"],
  },
];
const paths = [
  "M108 80H170C219 80 200 24 262 24H405",
  "M108 80H405",
  "M108 80H170C219 80 200 136 262 136H405",
];
export default function Topology() {
  const [mode, setMode] = useState(0);
  return (
    <div className={s.topology}>
      <div className={s.modes} role="group" aria-label="Illustrate a policy">
        <span aria-hidden="true" style={{ transform: `translateX(${mode * 100}%)` }} />
        {modes.map(({ title }, i) => (
          <button key={title} aria-pressed={i === mode} onClick={() => setMode(i)}>
            {title}
          </button>
        ))}
      </div>
      <div className={s.network} aria-hidden="true">
        <svg viewBox="0 0 480 160" preserveAspectRatio="none" fill="none">
          {paths.map((d, i) => (
            <g key={d} opacity={mode === 0 && i === 2 ? 0.22 : 1}>
              <path d={d} stroke="#b0adff" strokeWidth="1.35" />
              <path
                d={d}
                pathLength="100"
                stroke="#5544ed"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray="4 96"
                className={s.packet}
                style={{
                  animationDelay: -i * 0.83 + "s",
                  animationDirection: mode === 2 && i === 0 ? "reverse" : "normal",
                }}
              />
            </g>
          ))}
        </svg>
        <div className={s.hub}>
          <Image src={symbol} alt="" width={46} height={46} />
        </div>
        {modes[mode].labels.map((label, i) => (
          <div key={i} className={s.endpoint} style={{ top: 15 + i * 35 + "%" }}>
            <Image
              src={"/providers/" + ["postgresql", "neon", "supabase"][i] + ".svg"}
              width={17}
              height={17}
              alt=""
            />
            <span key={label}>{label}</span>
          </div>
        ))}
      </div>
      <span className="sr-only" aria-live="polite">
        {modes[mode].detail}
      </span>
    </div>
  );
}
