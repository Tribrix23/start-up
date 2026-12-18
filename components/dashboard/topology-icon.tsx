import styles from "./topology-icon.module.css";

export default function TopologyIcon({ size = 18 }: { size?: number }) {
  return <svg className={styles.icon} width={size} height={size} viewBox="0 0 256 256" fill="none" stroke="currentColor" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <g className={styles.network}>
      <path d="m106 78 12 28m33 14 26-9m-67 33-36 32m73-33 34 26" />
      <circle cx="128" cy="128" r="24" />
      <g className={styles.top}><circle cx="96" cy="56" r="24" /></g>
      <g className={styles.upperRight}><circle cx="200" cy="104" r="24" /></g>
      <g className={styles.left}><circle cx="56" cy="192" r="24" /></g>
      <g className={styles.right}><circle cx="200" cy="184" r="24" /></g>
    </g>
  </svg>;
}
