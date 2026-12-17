import { useId } from "react";
import styles from "./database-network.module.css";

const nodes = [
  { name: "PostgreSQL", detail: "Primary", x: 140, y: 170, pipe: "M340 310H230Q210 310 210 290V190Q210 170 190 170H184" },
  { name: "Neon", detail: "Read replica", x: 400, y: 95, pipe: "M400 258V139" },
  { name: "MongoDB", detail: "Documents", x: 660, y: 170, pipe: "M460 310H570Q590 310 590 290V190Q590 170 610 170H616" },
  { name: "Supabase", detail: "Application data", x: 140, y: 450, pipe: "M340 310H230Q210 310 210 330V430Q210 450 190 450H184" },
  { name: "MySQL", detail: "Operational data", x: 400, y: 525, pipe: "M400 362V481" },
  { name: "Warehouse", detail: "Analytics", x: 660, y: 450, pipe: "M460 310H570Q590 310 590 330V430Q590 450 610 450H616" },
];

const outline = "M-44-29C-44-49 44-49 44-29V29C44 49-44 49-44 29Z";

export default function DatabaseNetwork() {
  const id = useId().replaceAll(":", "");
  return (
    <div className={styles.network} role="img" aria-label="Pollybase database connected to six databases in a star topology, with animated light beams flowing through the pipes and around each database">
      <div className={styles.heading}><span>ONE CONNECTED DATA PLANE</span><h2>Your databases. Working together.</h2></div>
      <svg className={styles.diagram} viewBox="0 0 800 640" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff" /><stop offset="1" stopColor="#f1edff" /></linearGradient>
          <filter id={`${id}-glow`} x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="2" /></filter>
        </defs>
        {nodes.map((node, index) => (
          <g key={node.name} style={{ animationDelay: `${-index * 1.1}s` }} className={styles.branch}>
            <path className={styles.pipe} d={node.pipe} />
            <path className={styles.pipeGlow} d={node.pipe} pathLength="1" filter={`url(#${id}-glow)`} />
            <path className={styles.pipeBeam} d={node.pipe} pathLength="1" />
          </g>
        ))}
        {nodes.map((node, index) => (
          <g key={node.name} transform={`translate(${node.x} ${node.y})`} className={styles.database} style={{ animationDelay: `${-index * 1.1}s` }}>
            <path d={outline} fill={`url(#${id}-glass)`} className={styles.outline} />
            <ellipse cy="-29" rx="44" ry="15" className={styles.lid} />
            <path d="M-44-10C-44 10 44 10 44-10M-44 10C-44 30 44 30 44 10" className={styles.rings} />
            <path d={outline} pathLength="1" className={styles.borderGlow} filter={`url(#${id}-glow)`} />
            <path d={outline} pathLength="1" className={styles.borderBeam} />
            <circle cx="28" cy="28" r="3" className={styles.status} />
            <text y="73" className={styles.name}>{node.name}</text>
            <text y="93" className={styles.detail}>{node.detail}</text>
          </g>
        ))}
        <g transform="translate(400 310)" className={`${styles.database} ${styles.hub}`}>
          <g transform="scale(1.36)">
            <path d={outline} fill={`url(#${id}-glass)`} className={styles.outline} />
            <ellipse cy="-29" rx="44" ry="15" className={styles.lid} />
            <path d="M-44-10C-44 10 44 10 44-10M-44 10C-44 30 44 30 44 10" className={styles.rings} />
            <path d={outline} pathLength="1" className={styles.borderGlow} filter={`url(#${id}-glow)`} />
            <path d={outline} pathLength="1" className={styles.borderBeam} />
          </g>
          <text y="88" className={styles.hubName}>pollybase</text>
          <text y="109" className={styles.detail}>Your control plane</text>
        </g>
      </svg>
      <p>One workspace. Every connection in sync.</p>
    </div>
  );
}
