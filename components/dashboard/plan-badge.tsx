import styles from "./plan-badge.module.css";

export default function PlanBadge({ plan }: { plan: string }) {
  return (
    <span className={styles.badge} title={plan + " workspace plan"}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path fill="#d8ddff" d="M1 10 6 4h10l5 6-10 11Z" />
        <path fill="#92adff" d="m1 10 5-6 1 6Z" />
        <path fill="#fcfdff" d="m6 4 1 6 4-6Zm5 0 4 6 1-6Z" />
        <path fill="#a1eaff" d="m7 10 4-6 4 6Z" />
        <path fill="#b3a2ff" d="m15 10 1-6 5 6Z" />
        <path fill="#abb7ff" d="m1 10 10 11-4-11Z" />
        <path fill="#f8fbff" d="m7 10 4 11 4-11Z" />
        <path fill="#7cd5ff" d="m15 10-4 11 10-11Z" />
        <path className={styles.facet} fill="#fafcff" d="m15 10-4 11 10-11Z" />
        <path stroke="#f4ffff" strokeWidth=".8" d="M1.5 10h19" />
        <path className={styles.glint} fill="#fcfdff" d="M19 0c.6 3.2.8 3.4 4 4-3.2.6-3.4.8-4 4-.6-3.2-.8-3.4-4-4 3.2-.6 3.4-.8 4-4Z" />
      </svg>
      <span>{plan}</span>
    </span>
  );
}
