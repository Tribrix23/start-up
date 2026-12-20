"use client";

import styles from "./smoke-reveal-text.module.css";

// Only the smoke-reveal mode, extracted from the user's approved AnimatedText.tsx.
export default function SmokeRevealText({ text, onReveal }: { text: string; onReveal: () => void }) {
  return <span className={styles.word} onAnimationEnd={event => { if (event.target === event.currentTarget) onReveal(); }}>{text}</span>;
}
