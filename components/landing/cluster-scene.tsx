import { memo, useEffect, useRef, type PointerEvent } from "react";
import { getImageProps } from "next/image";
import symbol from "@/public/pollybase-symbol-transparent.png";
import postgres from "@/public/providers/postgresql.svg";
import mongo from "@/public/providers/mongodb.svg";
import supabase from "@/public/providers/supabase.svg";
import neon from "@/public/providers/neon.svg";
import s from "./cluster-hero.module.css";

// Versioned URLs let the browser reuse the same assets across visits and layouts.
const { props: logo } = getImageProps({ src: symbol, width: 144, height: 144, alt: "" });
const providers = [
  [postgres.src, "PostgreSQL"],
  [mongo.src, "MongoDB"],
  [supabase.src, "Supabase"],
  [neon.src, "Neon"],
];

// Every tile uses the same 2:1 projection, including its bevel and lower lip.
function Surfaces() {
  return (
    <defs>
      <radialGradient id="pb-fade">
        <stop offset=".48" stopColor="white" />
        <stop offset="1" stopColor="white" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="pb-lid" x2=".4" y2="1">
        <stop stopColor="white" />
        <stop offset=".48" stopColor="#fafaff" />
        <stop offset="1" stopColor="#e5e6ff" />
      </linearGradient>
      <linearGradient id="pb-edge">
        <stop stopColor="#e5e4ff" />
        <stop offset=".05" stopColor="#fafaff" />
        <stop offset=".45" stopColor="#dadbff" />
        <stop offset=".5" stopColor="#f6f4ff" />
        <stop offset=".56" stopColor="#b6bbf8" />
        <stop offset=".94" stopColor="#cecfff" />
        <stop offset="1" stopColor="#f9f8ff" />
      </linearGradient>
      <linearGradient id="pb-glass">
        <stop stopColor="#978eff" />
        <stop offset=".035" stopColor="#7461ff" />
        <stop offset=".25" stopColor="#5442e7" />
        <stop offset=".45" stopColor="#7560ff" />
        <stop offset=".5" stopColor="#ada1ff" />
        <stop offset=".56" stopColor="#6044df" />
        <stop offset=".9" stopColor="#3529c9" />
        <stop offset="1" stopColor="#8d7cff" />
      </linearGradient>
      <radialGradient id="pb-core">
        <stop stopColor="#2720b9" />
        <stop offset=".79" stopColor="#7157ff" />
        <stop offset="1" stopColor="#c9c5ff" />
      </radialGradient>
      <radialGradient id="pb-shadow">
        <stop stopColor="#4b32db" stopOpacity=".42" />
        <stop offset="1" stopColor="#756aff" stopOpacity="0" />
      </radialGradient>
      <path
        id="pb-top"
        d="M-117 -8L-16 -59Q0 -67 16 -59L117 -8Q133 0 117 8L16 59Q0 67 -16 59L-117 8Q-133 0 -117 -8Z"
      />
      <path id="pb-side" d="M-125 0V19Q-125 24 -117 27L-16 78Q0 86 16 78L117 27Q125 24 125 19V0Z" />
      <g id="pb-white" stroke="#bfc2ee" strokeWidth="1.2">
        <use href="#pb-side" fill="url(#pb-edge)" />
        <use href="#pb-top" fill="url(#pb-lid)" />
        <use href="#pb-top" transform="scale(.965)" stroke="white" strokeWidth="2" fill="none" />
      </g>
      <g id="pb-chip">
        <use href="#pb-side" fill="url(#pb-glass)" stroke="#6154fa" />
        <use href="#pb-top" fill="url(#pb-core)" stroke="#ddd9ff" />
        <use href="#pb-top" transform="scale(.938)" stroke="white" strokeOpacity=".7" fill="none" />
        <path
          d="M-124 14Q-124 18 -115 22L-16 72Q0 80 16 72L115 22Q124 18 124 14"
          stroke="#c7bdff"
          strokeWidth="1.5"
          fill="none"
        />
        <path
          d="M-95 25l28 14M76 35l20 -10"
          stroke="white"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeDasharray="1 6"
        />
      </g>
      <pattern id="pb-grid" width="96" height="48" patternUnits="userSpaceOnUse">
        <path d="M0 0L96 48M0 48L96 0" stroke="#aca5ea" opacity=".32" strokeWidth=".75" />
        <circle cx="48" cy="24" r="1.45" fill="#bdb5f6" />
      </pattern>
    </defs>
  );
}

function EngineBase() {
  return (
    <g>
      <ellipse cy="112" rx="204" ry="90" fill="url(#pb-shadow)" />
      <use
        href="#pb-top"
        transform="translate(0 96) scale(1.42)"
        stroke="#b7b2fe"
        strokeDasharray="4 5"
        fill="none"
      />
      <use
        href="#pb-top"
        transform="translate(0 96) scale(1.24)"
        stroke="#c4c3ff"
        fill="#edeaff"
        fillOpacity=".65"
      />
      <use href="#pb-white" y="82" />
    </g>
  );
}

function Stack() {
  return (
    <g>
      <g className={s.bottom}>
        <use href="#pb-chip" y="58" />
      </g>
      <g className={s.middle}>
        <use href="#pb-chip" y="29" />
      </g>
      <g className={s.lid}>
        <use href="#pb-white" />
        <image href={logo.src} width="144" height="144" x="-70" y="-72" />
      </g>
    </g>
  );
}

function Socket({ index, x, y, compact }: { index: number; x: number; y: number; compact: boolean }) {
  const [src, name] = providers[index];
  return (
    <g transform={`translate(${x} ${y})`} className={s.socket}>
      <ellipse rx="97" ry="46" cy="26" fill="url(#pb-shadow)" opacity=".55" />
      <use
        href="#pb-top"
        transform="translate(0 18) scale(.68)"
        fill="none"
        stroke="#bcb6fe"
        strokeWidth="1.6"
      />
      <g className={s.cap}>
        <use href="#pb-white" transform="translate(0 7) scale(.53)" />
        <use href="#pb-white" transform="translate(0 -3) scale(.53)" />
        <image href={src} width="40" height="40" x="-20" y="-25" />
      </g>
      <text
        textAnchor="middle"
        y="83"
        fontSize={compact ? 21 : 14}
        fontWeight="550"
        fill="#4c5375"
        letterSpacing="-.03em"
      >
        {name}
      </text>
    </g>
  );
}

function Wires({ path, index }: { path: string; index?: number }) {
  return (
    <g fill="none" strokeLinejoin="round" strokeLinecap="round">
      {[-8, 8].map((offset) => (
        <path key={offset} transform={`translate(0 ${offset})`} d={path} stroke="#c5c0ff" strokeWidth="1.1" />
      ))}
      <path d={path} stroke="white" strokeWidth="5" />
      <path d={path} stroke="#9f96fa" strokeWidth="2" />
      {index !== undefined && <path
        d={path}
        className={s.pulse}
        pathLength="100"
        stroke="#5747fa"
        strokeDasharray="9 91"
        strokeWidth="3.6"
        style={{ animationDelay: -index * 0.79 + "s" }}
      />}
    </g>
  );
}

// Recompose the same four routes around a taller central stack on phones.
function Circuit({ compact = false }: { compact?: boolean }) {
  const center = compact ? 300 : 560;
  const mask = compact ? "pb-mobile-mask" : "pb-desktop-mask";
  const left = [compact ? 94 : 232, compact ? 94 : 146];
  const upper = compact ? "M94 98L300 201" : "M232 95L319 139Q331 145 349 145H382Q397 145 409 151L560 227";
  const lower = compact ? "M94 300L300 197" : "M146 232H243Q258 232 270 238L318 262Q338 272 358 262L560 161";
  return (
    <svg
      className={compact ? s.phoneBoard : s.desktop}
      viewBox={compact ? "0 0 600 404" : "0 0 1120 360"}
      aria-hidden="true"
    >
      <mask id={mask} maskUnits="userSpaceOnUse" x="-300" y="-120" width="1800" height="650">
        <ellipse
          cx={center}
          cy={compact ? 190 : 168}
          rx={compact ? 465 : 830}
          ry={compact ? 217 : 225}
          fill="url(#pb-fade)"
        />
      </mask>
      <g className={s.board} mask={`url(#${mask})`}>
        <rect x="-400" y="-90" width="1950" height="620" fill="url(#pb-grid)" />
        {[0, 1].map((side) => (
          <g key={side} transform={side ? `translate(${2 * center} 0) scale(-1 1)` : undefined}>
            <g stroke="#c2befa" strokeWidth="1.25" fill="none">
              <path d="M-80 70H28Q43 70 55 76L147 122H193M-50 337L245 189H297M-120 205H77L134 176M42 0L160 59H196M229 383L355 320H403L515 264M317 -10L456 60H497" />
              <path d="M-80 81H26Q41 81 53 87L145 133H171M-50 347L244 200H276M250 383L356 330H406L518 274" />
              {[
                [297, 189],
                [134, 176],
                [171, 133],
                [456, 60],
                [403, 320],
              ].map(([cx, cy]) => (
                <circle key={cx} cx={cx} cy={cy} r="4" fill="#fcfcff" />
              ))}
            </g>
          </g>
        ))}
      </g>
      {[0, 1].map((side) => (
        <g key={side} transform={side ? `translate(${2 * center} 0) scale(-1 1)` : undefined}>
          <Wires path={upper} index={compact ? undefined : side * 2} />
          <Wires path={lower} index={compact ? undefined : side * 2 + 1} />
        </g>
      ))}
      <g transform={compact ? "translate(300 142) scale(.88)" : "translate(560 116)"}>
        <EngineBase />
        {!compact && <Stack />}
      </g>
      {[0, 1].map((side) => (
        <g key={side}>
          {left.map((x, i) => (
            <Socket
              key={i}
              index={side * 2 + i}
              x={side ? 2 * center - x : x}
              y={(compact ? [80, 282] : [77, 214])[i]}
              compact={compact}
            />
          ))}
        </g>
      ))}
    </svg>
  );
}

// Mobile wires are straight. Slide short light streaks over the static board
// rather than repainting four filtered SVG strokes on every frame.
function PhoneCircuit() {
  return (
    <div className={s.phone} aria-hidden="true">
      <Circuit compact />
      {[0, 1].map(side => (
        <div className={s.signals} key={side}>
          {[0, 1].map(row => (
            <div className={s.track} key={row}>
              <span style={{ animationDelay: -(side * 2 + row) * 0.79 + "s" }} />
            </div>
          ))}
        </div>
      ))}
      <svg className={s.phoneStack} viewBox="-126 -72 252 216">
        <Stack />
      </svg>
    </div>
  );
}

function ClusterScene() {
  const scene = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = scene.current;
    if (!node) return;
    let visible = true;
    const sync = () => node.toggleAttribute("data-paused", !visible || document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(node);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);


  function move(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") return;
    const el = event.currentTarget,
      box = el.getBoundingClientRect();
    el.style.setProperty("--dx", `${(event.clientX - box.left - box.width / 2) * 0.014}px`);
    el.style.setProperty("--dy", `${(event.clientY - box.top - box.height / 2) * 0.04}px`);
  }
  function reset(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.style.removeProperty("--dx");
    event.currentTarget.style.removeProperty("--dy");
  }
  return (
    <div ref={scene} className={s.scene} onPointerMove={move} onPointerLeave={reset}>
      <svg width="0" height="0" className={s.defs} aria-hidden="true">
        <Surfaces />
      </svg>
      <Circuit />
      <PhoneCircuit />
    </div>
  );
}

export default memo(ClusterScene);
