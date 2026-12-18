import type { Blueprint } from "@/lib/dashboard/blueprints";
import styles from "./new-cluster-form.module.css";

export default function BlueprintPreview({ blueprint }: { blueprint: Blueprint }) {
  const count = blueprint.nodes.length;
  const bridge = blueprint.slug === "vpc-agent-bridge";
  const positions = bridge ? [{ x: 100, y: 75 }, { x: 300, y: 75 }, { x: 500, y: 75 }] : count === 4 ? [{ x: 110, y: 75 }, { x: 420, y: 20 }, { x: 420, y: 85 }, { x: 420, y: 150 }] : [{ x: 150, y: 75 }, { x: 440, y: 30 }, { x: 440, y: 130 }];
  return <div className={styles.blueprintPreview}>
    <svg viewBox="0 0 600 230" role="img" aria-label={`${blueprint.name} topology: ${blueprint.nodes.join(", ")}`}>
      {positions.slice(1).map((position, index) => { const from = bridge ? positions[index] : positions[0]; return <path key={index} d={`M${from.x + 35} ${from.y + 22}C${from.x + 110} ${from.y + 22} ${position.x - 110} ${position.y + 22} ${position.x - 35} ${position.y + 22}`} fill="none" stroke="#cec6e8" strokeWidth="1.5" />; })}
      {positions.map((position, index) => <g key={blueprint.nodes[index]} transform={`translate(${position.x} ${position.y})`}>
        <path d="M-35 10V43C-35 59 35 59 35 43V10" fill="#fff" stroke={index ? "#c1b5dd" : "#9481cf"} strokeWidth="1.3" />
        <ellipse cy="10" rx="35" ry="10" fill={index ? "#faf8ff" : "#f0eaff"} stroke={index ? "#c1b5dd" : "#9481cf"} strokeWidth="1.3" />
        <path d="M-35 27C-35 42 35 42 35 27" fill="none" stroke="#ddd5ed" />
        <text y="77" textAnchor="middle" fill="#8d859f" fontSize="10" fontFamily="monospace">{blueprint.nodes[index]}</text>
      </g>)}
    </svg>
    <div>{blueprint.details.map(detail => <span key={detail}>{detail}</span>)}</div>
  </div>;
}
