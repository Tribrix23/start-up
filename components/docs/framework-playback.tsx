"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowClockwise } from "@phosphor-icons/react";
import panel from "./concept-preview.module.css";
import s from "./framework-motion.module.css";

type Frame = { label: string; caption: string; art: ReactNode };
export function Playback({ title, frames }: { title: string; frames: Frame[] }) {
  const root = useRef<HTMLElement>(null);
  const [selected, select] = useState(0);
  const [run, replay] = useState(0);
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    // A page transition can briefly carry lower diagrams through the viewport.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        clearTimeout(timer);
        const latest = entries[entries.length - 1];
        if (!latest.isIntersecting) {
          replay(0);
          return;
        }
        if (latest.intersectionRatio < 0.28) return;
        timer = setTimeout(() => {
          replay((n) => n || 1);
        }, 160);
      },
      { threshold: [0, 0.28] },
    );
    observer.observe(node);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, []);
  const frame = frames[selected];
  return (
    <figure ref={root} className={panel.figure} aria-label={title}>
      <div className={panel.controls} role="group" aria-label={title}>
        {frames.length === 1 ? (
          <span className={s.heading}>{title}</span>
        ) : (
          frames.map(({ label }, i) => (
            <button
              key={label}
              type="button"
              aria-pressed={selected === i}
              onClick={() => {
                select(i);
                replay((n) => n + 1);
              }}
            >
              {label}
            </button>
          ))
        )}
        <button
          type="button"
          title="Replay animation"
          aria-label="Replay animation"
          className={panel.replay}
          onClick={() => replay((n) => n + 1)}
        >
          <ArrowClockwise size={17} />
        </button>
      </div>
      <div className={panel.canvas} data-play={run > 0} key={run}>
        <svg className={s.art} viewBox="0 0 448 184" aria-hidden="true">
          {frame.art}
        </svg>
      </div>
      <figcaption aria-live="polite">{frame.caption}</figcaption>
    </figure>
  );
}
