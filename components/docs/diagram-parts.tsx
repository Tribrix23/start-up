import type { ReactNode } from "react";
import s from "./signal-demo.module.css";

const ink = "#1d2c49",
  muted = "#5e6f8b",
  line = "#dfe5f5",
  violet = "#5649eb",
  emerald = "#077b62",
  rust = "#b64d27";
const at = (t: number) => ({ animationDelay: t + "s" });
function Text({
  x,
  y,
  children,
  fill = ink,
  size = 14,
  align = "middle",
  bold = false,
}: {
  x: number;
  y: number;
  children: ReactNode;
  fill?: string;
  size?: number;
  align?: "start" | "middle" | "end";
  bold?: boolean;
}) {
  return (
    <text x={x} y={y} fontSize={size} textAnchor={align} fontWeight={bold ? 650 : 510} fill={fill}>
      {children}
    </text>
  );
}
function Card({
  x,
  y,
  width,
  height,
  children,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  children: ReactNode;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect className={s.panel} width={width} height={height} rx="12" />
      {children}
    </g>
  );
}
function Pulse({ x, y, color = violet, t = 0 }: { x: number; y: number; color?: string; t?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle className={s.glow} style={at(t)} r="10" fill={color} fillOpacity=".28" />
      <circle className={s.pop} style={at(t)} r="4.5" fill={color} stroke="white" strokeWidth="1.5" />
    </g>
  );
}
function Wire({ d, t = 0.22, color = violet }: { d: string; t?: number; color?: string }) {
  return (
    <g fill="none" strokeLinecap="round">
      <path d={d} stroke={color} opacity=".32" strokeWidth="1.5" />
      <path d={d} stroke={color} className={s.beam} style={at(t)} pathLength={1} strokeWidth="3.6" />
    </g>
  );
}
function Status({ x, y, fail = false, t = 0.9 }: { x: number; y: number; fail?: boolean; t?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={s.stamp} style={at(t)}>
        <circle r="12" fill={fail ? rust : emerald} stroke="white" strokeWidth="2" />
        <path
          d={fail ? "M-4-4l8 8m0-8-8 8" : "M-5 0l3 3 7-7"}
          stroke="white"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2.3"
          fill="none"
        />
      </g>
    </g>
  );
}
function Stripe({
  x,
  y,
  w,
  color = violet,
  delay = 0,
  h = 10,
}: {
  x: number;
  y: number;
  w: number;
  color?: string;
  delay?: number;
  h?: number;
}) {
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx={Math.min(h / 2, 5)}
      fill={color}
      className={s.bar}
      style={at(delay)}
    />
  );
}
function Shield({ ok = true }: { ok?: boolean }) {
  return (
    <>
      <path
        d="M0-24Q12-17 21-17V0Q21 16 0 25Q-21 16-21 0V-17Q-11-17 0-24"
        fill={ok ? "#eae8ff" : "#fff0e6"}
        stroke={ok ? violet : rust}
        strokeWidth="2"
      />
      <path
        d={ok ? "M-9 0l6 6L10-7" : "M-7-7l14 14m0-14-14 14"}
        fill="none"
        stroke={ok ? violet : rust}
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={s.stroke}
        style={at(0.66)}
        pathLength={1}
      />
    </>
  );
}
function Padlock() {
  return (
    <>
      <path
        d="M-12-2v-9a12 12 0 1 1 24 0v9"
        fill="none"
        stroke="#253454"
        strokeWidth="4"
        className={s.swing}
        style={at(0.65)}
      />
      <rect x="-20" y="-6" width="40" height="30" rx="7" fill={violet} />
      <rect x="-17" y="-4" width="34" height="2" rx="1" fill="#a59eff" />
      <path d="M0 7v7" stroke="white" strokeWidth="3" strokeLinecap="round" />
      <circle cy="6" r="3.5" fill="white" />
    </>
  );
}
function Stack({
  x,
  y,
  small = false,
  children,
}: {
  x: number;
  y: number;
  small?: boolean;
  children?: ReactNode;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${small ? 0.69 : 1})`}>
      <ellipse cy="39" rx="54" ry="17" fill="#7770ff" opacity=".12" />
      <ellipse cy="39" rx="40" ry="11" fill="#7668f1" opacity=".13" />
      {[2, 1, 0].map((level) => (
        <g key={level} transform={`translate(0 ${level * 10})`}>
          <g className={s.lift} style={at(0.15 * (2 - level))}>
            <path
              d="M-52-4v7q0 4 6 7l38 19q8 4 16 0l38-19q6-3 6-7v-7Z"
              fill={level ? "#5042dc" : "#c4c4ff"}
            />
            <path d="M0 19v12l46-21q6-3 6-7v-7Z" fill="#25198a" opacity=".18" />
            <path
              d="M-46-10l38-19q8-4 16 0l38 19q12 6 0 12l-38 19q-8 4-16 0L-46 2q-12-6 0-12Z"
              stroke={level ? "#c2bdff" : "#afaffe"}
              fill={level ? "#867aff" : "white"}
            />
            {level ? (
              <path d="M22 14l2-1m4-2 2-1m4-2 2-1" stroke="white" strokeWidth="2" strokeLinecap="round" />
            ) : (
              (children ?? (
                <image href="/pollybase-symbol-transparent.png" x="-33" y="-40" width="66" height="66" />
              ))
            )}
          </g>
        </g>
      ))}
    </g>
  );
}
function comparison(
  title: string,
  draw: (alternate: boolean) => ReactNode,
  first: [string, string],
  second: [string, string],
) {
  return () => ({
    title,
    frames: [first, second].map(([label, caption], i) => ({ label, caption, art: draw(i === 1) })),
  });
}
export {
  Text,
  Card,
  Pulse,
  Wire,
  Status,
  Stripe,
  Shield,
  Padlock,
  Stack,
  comparison,
  at,
  ink,
  muted,
  line,
  violet,
  emerald,
  rust,
};
