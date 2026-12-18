import styles from "./topology-icon.module.css";

export default function TopologyIcon() {
  return <svg className={styles.icon} width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
    <g className={styles.network}>
      <path d="M12 9V5M9.4 13.5 5.5 17M14.6 13.5l3.9 3.5" />
      <circle cx="12" cy="12" r="3" />
      <g className={styles.top}><circle cx="12" cy="3" r="2" /></g>
      <g className={styles.left}><circle cx="4" cy="18.5" r="2" /></g>
      <g className={styles.right}><circle cx="20" cy="18.5" r="2" /></g>
    </g>
  </svg>;
}
