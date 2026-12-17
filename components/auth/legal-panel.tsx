"use client";

import { useEffect, useRef } from "react";
import { X } from "@phosphor-icons/react";
import styles from "./legal-panel.module.css";

export type LegalDocument = "terms" | "privacy";

export default function LegalPanel({ document, onChange, onClose }: {
  document: LegalDocument;
  onChange: (document: LegalDocument) => void;
  onClose: () => void;
}) {
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { closeButton.current?.focus(); }, []);

  return (
    <section id="auth-legal-panel" className={styles.panel} aria-labelledby="auth-legal-title" onKeyDown={event => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); }
    }}>
      <header className={styles.header}>
        <span>POLLYBASE LEGAL</span>
        <button ref={closeButton} type="button" className={styles.close} onClick={onClose} aria-label="Close legal document"><X size={21} /></button>
      </header>
      <nav className={styles.tabs} aria-label="Legal documents">
        <button type="button" aria-current={document === "terms" ? "page" : undefined} onClick={() => onChange("terms")}>Terms and Agreements</button>
        <button type="button" aria-current={document === "privacy" ? "page" : undefined} onClick={() => onChange("privacy")}>Privacy Policy</button>
      </nav>
      <div className={styles.content} key={document}>
        <span className={styles.eyebrow}>LEGAL DOCUMENT</span>
        <h2 id="auth-legal-title">{document === "terms" ? "Terms and Agreements" : "Privacy Policy"}</h2>
        <div className={styles.rule} />
        <p>{document === "terms" ? "The terms for Pollybase haven’t been published yet." : "The privacy policy for Pollybase hasn’t been published yet."}</p>
      </div>
    </section>
  );
}
