"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, Copy } from "@phosphor-icons/react";
import styles from "./docs-page.module.css";

type DocsQuickstartProps = {
  agentSnippet: string;
  cliSnippet: string;
};

export default function DocsQuickstart({ agentSnippet, cliSnippet }: DocsQuickstartProps) {
  const [tab, setTab] = useState(0);
  const [copyStatus, setCopyStatus] = useState("");
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const id = useId();
  const snippet = tab === 0 ? agentSnippet : cliSnippet;

  useEffect(() => () => { if (copyTimer.current) clearTimeout(copyTimer.current); }, []);

  async function copy() {
    if (copyTimer.current) clearTimeout(copyTimer.current);
    try {
      await navigator.clipboard.writeText(snippet);
      setCopyStatus("Copied to clipboard");
      copyTimer.current = setTimeout(() => setCopyStatus(""), 2200);
    } catch {
      setCopyStatus("Copy unavailable. Select the snippet text to copy it.");
    }
  }

  return (
    <div id="quickstart" className={styles.quickstart}>
      <div className={styles.snippetHeader}>
        <div role="tablist" aria-label="Setup snippet">
          {["Agent Prompt", "CLI"].map((label, index) => (
            <button
              type="button"
              role="tab"
              key={label}
              ref={node => { tabs.current[index] = node; }}
              id={`${id}-tab-${index}`}
              aria-controls={`${id}-panel-${index}`}
              aria-selected={tab === index}
              tabIndex={tab === index ? 0 : -1}
              onClick={() => { setTab(index); setCopyStatus(""); }}
              onKeyDown={event => {
                let next = index;
                if (event.key === "ArrowLeft" || event.key === "ArrowRight") next = 1 - index;
                else if (event.key === "Home") next = 0;
                else if (event.key === "End") next = 1;
                else return;
                event.preventDefault();
                setTab(next);
                setCopyStatus("");
                tabs.current[next]?.focus();
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-label={copyStatus === "Copied to clipboard" ? "Copied snippet" : "Copy snippet"}
          onClick={copy}
        >
          {copyStatus === "Copied to clipboard" ? <Check size={15} /> : <Copy size={15} />}
        </button>
      </div>
      {[agentSnippet, cliSnippet].map((text, index) => (
        <div
          className={styles.snippetPanel}
          role="tabpanel"
          data-mode={index === 0 ? "agent" : "cli"}
          id={`${id}-panel-${index}`}
          aria-labelledby={`${id}-tab-${index}`}
          hidden={tab !== index}
          key={index}
          tabIndex={0}
        >
          <pre><code>{text}</code></pre>
        </div>
      ))}
      <p className={styles.snippetNote}>
        {tab === 1
          ? "Illustrative CLI reference. Package availability and commands have not been verified; do not use with production credentials."
          : "Start with the current UI preview. Database connections and policy execution require a backend service."}
      </p>
      <span className={styles.copyStatus} role="status">{copyStatus}</span>
    </div>
  );
}
