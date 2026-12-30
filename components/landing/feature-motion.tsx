import type { features } from "@/lib/landing/content";
import s from "./feature-motion.module.css";

type Visual = (typeof features)[number]["visual"];

function Disk({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {[24, 12, 0].map((d) => (
        <g key={d} transform={`translate(0 ${d})`}>
          <path d="M-24 0V12a24 9 0 0 0 48 0V0" fill="url(#disk-face)" />
          <ellipse rx="24" ry="9" fill="#f5f5ff" />
          <circle cx="14" cy="12" r="1.5" stroke="none" fill="#6555f6" />
        </g>
      ))}
    </g>
  );
}

function Layer({ x, y, active = false }: { x: number; y: number; active?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-31 0V10L0 27L31 10V0" fill={active ? "#594de5" : "#e2e3ff"} />
      <path d="M0 17V27" />
      <path d="M-31 0L0 -17L31 0L0 17Z" fill={active ? "#9289ff" : "#fafaff"} />
      <path d="M-15 0L0 -8L15 0L0 8Z" fill={active ? "#d6d2ff" : "#e2e0ff"} stroke="none" />
    </g>
  );
}

export default function FeatureMotion({ kind }: { kind: Visual }) {
  return (
    <svg
      className={s.art}
      viewBox="0 0 220 115"
      fill="none"
      stroke="#9e9be6"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {kind === "shards" && (
        <>
          <path d="M110 18V42M110 42L36 79M110 42L184 79M110 42V90" stroke="#8276f6" strokeDasharray="3 3" />
          <Layer x={36} y={73} />
          <Layer x={110} y={86} />
          <Layer x={184} y={73} />
          <g className={s.lift}>
            <Layer x={110} y={23} active />
          </g>
        </>
      )}
      {kind === "replication" && (
        <>
          <defs>
            <linearGradient id="disk-face">
              <stop stopColor="#d0d0ff" />
              <stop offset=".34" stopColor="white" />
              <stop offset="1" stopColor="#b5b2ff" />
            </linearGradient>
          </defs>
          <path d="M48 46H172M48 70H172" strokeDasharray="3 4" />
          <path
            d="M55 46H165M165 70H55"
            strokeWidth="2.5"
            stroke="#6354f2"
            strokeDasharray="12 88"
            pathLength="100"
            className={s.packet}
          />
          <Disk x={45} y={41} />
          <Disk x={175} y={41} />
          <path d="M126 41L131 46L126 51M94 65L89 70L94 75" stroke="#594bec" strokeWidth="1.7" />
        </>
      )}
      {kind === "query" && (
        <g transform="translate(27 13)">
          <rect width="166" height="89" rx="7" fill="white" />
          <path d="M0 21H166M0 38H166M0 55H166M0 72H166M32 0V89M106 0V89" stroke="#d7d8f2" />
          <g className={s.scan}>
            <rect x="-8" y="37" width="182" height="19" rx="4" fill="#e3e1ff" stroke="#7667f3" />
          </g>
          {[0, 1, 2, 3, 4].map((i) => (
            <path
              key={i}
              d={`M12 ${12 + i * 17}h8m24 0h${[23, 48, 35, 43, 27][i]}M118 ${12 + i * 17}h27`}
              stroke={i === 0 ? "#7263ef" : "#b1b3db"}
              strokeWidth="4"
              strokeLinecap="round"
            />
          ))}
          <path
            d="M123 55L129 82L135 74L143 83L148 78L140 70L151 67Z"
            fill="#6456ee"
            stroke="#fff"
            strokeWidth="2"
          />
        </g>
      )}
      {kind === "backups" && (
        <>
          <defs>
            <linearGradient id="backup-face">
              <stop stopColor="#c6c5ff" />
              <stop offset=".35" stopColor="white" />
              <stop offset="1" stopColor="#aba8ff" />
            </linearGradient>
          </defs>
          <g transform="translate(85 34) scale(1.37)">
            {[24, 12, 0].map((y) => (
              <g key={y} transform={`translate(0 ${y})`}>
                <path d="M-24 0V12a24 9 0 0 0 48 0V0" fill="url(#backup-face)" />
                <ellipse rx="24" ry="9" fill="#f6f5ff" />
              </g>
            ))}
          </g>
          <g className={s.lift}>
            <circle cx="135" cy="65" r="29" fill="white" stroke="#c4c1ff" />
            <circle cx="135" cy="65" r="24" fill="#7667f3" stroke="#594bec" />
            <path d="M125 57a13 13 0 1 1-2 13m-1-18v8h8m5-3v9l6 3" stroke="white" strokeWidth="2.6" strokeLinecap="round" />
          </g>
        </>
      )}
    </svg>
  );
}

export function GlobeGrid() {
  return (
    <svg className={s.globe} viewBox="0 0 250 118" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="vpc-light" cx=".5" cy="0" r=".6">
          <stop stopColor="#cac4ff" />
          <stop offset="1" stopColor="#fafaff" />
        </radialGradient>
      </defs>
      <g stroke="#b9b7f2" strokeWidth=".75">
        <circle cx="125" cy="156" r="127" fill="url(#vpc-light)" />
        {[35, 70, 100, 119].map((rx) => (
          <ellipse key={rx} cx="125" cy="156" rx={rx} ry="127" />
        ))}
        {[0, 1, 2, 3, 4].map((i) => (
          <ellipse key={i} cx="125" cy="156" rx="127" ry={114 - i * 19} />
        ))}
        <path d="M125 29V156" />
      </g>
      {["M22 84Q72 -20 158 46", "M92 61Q153 -39 227 82"].map((d, i) => (
        <g key={i}>
          <path d={d} stroke="#897df8" />
          <path
            d={d}
            className={s.packet}
            pathLength="100"
            stroke="#5041e0"
            strokeDasharray="8 92"
            strokeWidth="2"
            style={{ animationDelay: -i + "s" }}
          />
        </g>
      ))}
      {[
        [22, 84],
        [158, 46],
        [92, 61],
        [227, 82],
      ].map(([cx, cy]) => (
        <circle key={cx} cx={cx} cy={cy} r="4" fill="#6151ed" stroke="white" strokeWidth="2" />
      ))}
    </svg>
  );
}
