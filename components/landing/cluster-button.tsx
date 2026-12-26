import type { CSSProperties, ReactNode } from "react";
import styles from "./cluster-button.module.css";

const flameHeights = [7, 12, 17, 11, 22, 16, 10, 19, 26, 15, 10, 16, 23, 18, 11, 15, 25, 16, 11, 20, 14, 9, 17, 12, 7, 10];

type ClusterButtonProps = {
  onClick: () => void;
  label?: ReactNode;
  className?: string;
};

export default function ClusterButton({ onClick, label = "Start your cluster", className = "" }: ClusterButtonProps) {
  return (
    <button type="button" className={`button button-primary ${styles.button} ${className}`} onClick={onClick}>
      <span className={styles.flames} aria-hidden="true">
        {flameHeights.map((height, index) => (
          <span key={index} className={styles.column} style={{
            "--flame-height": `${height}px`,
            "--flame-delay": `${-(index * 97 % 1150)}ms`,
            "--flame-speed": `${830 + (index * 67 % 470)}ms`,
          } as CSSProperties} />
        ))}
      </span>
      <span className={styles.label}>{label}</span>
    </button>
  );
}
