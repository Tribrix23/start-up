import SpotlightCard from "@/components/landing/react-bits/SpotlightCard";
import s from "./getting-started.module.css";

export default function RequestFlow({ application = false }: { application?: boolean }) {
  return (
    <SpotlightCard
      theme="light"
      className={s.diagram}
      spotlightColor="#786aff"
      spotlightSize={210}
      intensity={0.39}
      borderGlow={0.5}
    >
      <svg
        viewBox="0 0 620 200"
        role="img"
        aria-label={
          application
            ? "Your server sends requests through the Pollybase gateway to PostgreSQL or PollyDB."
            : "A Pollybase cluster can connect to PostgreSQL or use built-in PollyDB storage."
        }
      >
        <defs>
          <linearGradient id="chip" x2="0" y2="1">
            <stop stopColor="white" />
            <stop offset="1" stopColor="#eeedff" />
          </linearGradient>
          <linearGradient id="edge">
            <stop stopColor="#8378ff" />
            <stop offset=".5" stopColor="#4338ca" />
            <stop offset="1" stopColor="#7569ff" />
          </linearGradient>
          <filter id="lift" x="-50%" y="-70%" width="200%" height="270%">
            <feDropShadow dx="0" dy="5" stdDeviation="5" floodColor="#30269a" floodOpacity=".09" />
          </filter>
          <path id="incoming" d="M122 91H256" pathLength="100" />
          <path id="pg" d="M332 91H365C407 91 398 52 440 52H457" pathLength="100" />
          <path id="pollydb" d="M332 91H365C407 91 398 148 440 148H457" pathLength="100" />
        </defs>
        <g fill="none" stroke="#c7c4fa" strokeWidth="1.5">
          <circle cx="294" cy="91" r="73" opacity=".46" strokeDasharray="2 6" />
          <circle cx="294" cy="91" r="56" opacity=".48" />
          {["incoming", "pg", "pollydb"].map((id) => (
            <g key={id}>
              <use href={"#" + id} />
              <use
                href={"#" + id}
                stroke="#675aff"
                strokeWidth="3"
                strokeLinecap="round"
                className={s.signal}
                data-route={id}
              />
            </g>
          ))}
        </g>
        <g filter="url(#lift)" stroke="#d5dcf0" fill="white">
          <rect x="62" y="61" width="60" height="60" rx="14" />
          <rect className={s.provider} x="457" y="30" width="142" height="44" rx="11" />
          <rect className={s.provider} x="457" y="126" width="142" height="44" rx="11" />
          <rect x="256" y="60" width="76" height="76" rx="18" stroke="none" fill="url(#edge)" />
          <rect x="256" y="55" width="76" height="76" rx="18" fill="#bdbaff" stroke="#a5a2f6" />
          <rect x="256" y="50" width="76" height="76" rx="18" fill="url(#chip)" stroke="#b8b5ff" />
        </g>
        <g fill="none" stroke="#283550" strokeWidth="2" strokeLinecap="round">
          {[78, 93].map((y) => (
            <g key={y}>
              <rect x="78" y={y} width="28" height="11" rx="3" />
              <path d={"M83 " + (y + 5.5) + "h4"} />
              <circle stroke="#6155f5" cx="100" cy={y + 5.5} r="1" />
            </g>
          ))}
        </g>
        <image href="/pollybase-symbol-transparent.png" x="251" y="45" width="86" height="86" />
        <image href="/providers/postgresql.svg" x="470" y="41" width="22" height="22" />
        <image
          className={s.pollydb}
          href="/pollybase-symbol-transparent.png"
          x="461"
          y="128"
          width="40"
          height="40"
        />
        <g fill="#283550" fontSize="14" fontWeight="550">
          <text x="92" y="147" textAnchor="middle">
            {application ? "Your server" : "Your cluster"}
          </text>
          <text x="294" y="164" textAnchor="middle">
            {application ? "Gateway" : "Pollybase"}
          </text>
          <text className={s.provider} x="501" y="57">
            PostgreSQL
          </text>
          <text className={s.provider} x="501" y="153">
            PollyDB
          </text>
        </g>
      </svg>
    </SpotlightCard>
  );
}
