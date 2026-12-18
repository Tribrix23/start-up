"use client";

import { useEffect, useRef } from "react";
import { X } from "@phosphor-icons/react";
import { legalDocuments } from "@/lib/legal/documents";
import styles from "./legal-panel.module.css";

export type LegalDocument = "terms" | "privacy";

export default function LegalPanel({ document, onChange, onClose }: {
  document: LegalDocument;
  onChange: (document: LegalDocument) => void;
  onClose: () => void;
}) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const content = legalDocuments[document];
  useEffect(() => { closeButton.current?.focus({ preventScroll: true }); }, []);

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
      <div className={styles.content} key={document} tabIndex={0} role="region" aria-label={`${content.title} content`}>
        <span className={styles.eyebrow}>DRAFT FOR REVIEW</span>
        <h2 id="auth-legal-title">{content.title}</h2>
        <div className={styles.rule} />
        <p>{content.introduction}</p>
        {content.sections.map((section, index) => <section className={styles.section} key={section.title}><h3><span>{String(index + 1).padStart(2, "0")}</span>{section.title}</h3><p>{section.text}</p></section>)}
        <p className={styles.contact}>Contact: <a href={`mailto:${content.contactEmail}`}>{content.contactEmail}</a></p>
        {document === "privacy" && <section className={styles.references} aria-label="Privacy law references"><h3>Official references</h3><ul>{legalDocuments.privacy.sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a></li>)}</ul></section>}
      </div>
    </section>
  );
}
