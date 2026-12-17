import type { features } from "@/lib/landing/content";
import styles from "./feature-motion.module.css";

type Visual = (typeof features)[number]["visual"];

export default function FeatureMotion({ kind }: { kind: Visual }) {
  return (
    <span aria-hidden="true" className={`${styles.art} ${styles[kind]}`}>
      <i /><i /><i />
    </span>
  );
}
