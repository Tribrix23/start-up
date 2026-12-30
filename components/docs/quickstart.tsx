"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Check, Code, Copy, Sparkle } from "@phosphor-icons/react";
import { agentSnippet, cliSnippet } from "@/lib/docs/content";
import TextType from "./react-bits/TextType";
import styles from "./docs-page.module.css";

const snippets = [
  {
    label: "Agent Prompt",
    text: agentSnippet,
    note: "Paste into your coding assistant after adding the Pollybase SDK to your server project.",
    icon: Sparkle,
  },
  {
    label: "JavaScript SDK",
    text: cliSnippet,
    note: "Install the supplied SDK folder or private archive first. Run on Node.js 20.3+ with a gateway:read cluster key.",
    icon: Code,
  },
];

export default function Quickstart({ initialTab }: { initialTab: "agent" | "sdk" }) {
  const id = useId();
  const [tab, setTab] = useState(initialTab === "sdk" ? 1 : 0);
  const [skipTyping, setSkipTyping] = useState(false);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">("idle");
  const [height, setHeight] = useState<number>();
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const content = useRef<HTMLDivElement>(null);
  const copyRequest = useRef(0);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useLayoutEffect(() => {
    const node = content.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setHeight(entry.contentRect.height));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(
    () => () => {
      copyRequest.current++;
      clearTimeout(resetTimer.current);
    },
    [],
  );

  function select(next: number) {
    if (next === tab) return;
    copyRequest.current++;
    clearTimeout(resetTimer.current);
    setCopyStatus("idle");
    setSkipTyping(true);
    setTab(next);
  }

  async function copy() {
    const request = ++copyRequest.current;
    clearTimeout(resetTimer.current);
    setSkipTyping(true);
    try {
      await navigator.clipboard.writeText(snippets[tab].text);
      if (request !== copyRequest.current) return;
      setCopyStatus("copied");
      resetTimer.current = setTimeout(() => setCopyStatus("idle"), 2000);
    } catch {
      if (request === copyRequest.current) setCopyStatus("error");
    }
  }

  const copied = copyStatus === "copied";
  return (
    <div id="quickstart" className={styles.quickstart}>
      <div className={styles.snippetHeader}>
        <div role="tablist" aria-label="Setup snippet" data-active={tab}>
          {snippets.map(({ label, icon: Icon }, index) => (
            <button
              type="button"
              role="tab"
              key={label}
              ref={(node) => {
                tabs.current[index] = node;
              }}
              id={`${id}-tab-${index}`}
              aria-controls={`${id}-panel-${index}`}
              aria-selected={tab === index}
              tabIndex={tab === index ? 0 : -1}
              onClick={() => select(index)}
              onKeyDown={(event) => {
                let next;
                if (event.key === "ArrowLeft" || event.key === "ArrowRight") next = 1 - index;
                else if (event.key === "Home") next = 0;
                else if (event.key === "End") next = 1;
                else return;
                event.preventDefault();
                select(next);
                tabs.current[next]?.focus();
              }}
            >
              <Icon size={16} weight={index === 0 ? "fill" : "bold"} aria-hidden />
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={styles.copy}
          aria-label="Copy snippet"
          data-copied={copied}
          onClick={copy}
        >
          <Copy size={16} aria-hidden />
          <Check size={16} weight="bold" aria-hidden />
          <span aria-hidden>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <div className={styles.snippetBody} style={{ height }}>
        <div ref={content}>
          {snippets.map(({ text, note }, index) => (
            <div
              className={styles.snippetPanel}
              role="tabpanel"
              data-mode={index === 0 ? "agent" : "cli"}
              id={`${id}-panel-${index}`}
              aria-labelledby={`${id}-tab-${index}`}
              hidden={tab !== index}
              key={index}
              tabIndex={0}
              onPointerDown={() => setSkipTyping(true)}
              onFocus={() => setSkipTyping(true)}
            >
              <pre>
                <code>
                  {index === 0 ? (
                    <TextType
                      text={text}
                      skip={skipTyping}
                      cursorColor="var(--docs-primary)"
                      initialDelay={110}
                      typingSpeed={27}
                    />
                  ) : (
                    text
                  )}
                </code>
              </pre>
              <p className={styles.snippetNote}>{note}</p>
            </div>
          ))}
          <span className={copyStatus === "error" ? styles.copyError : "sr-only"} role="status">
            {copied
              ? "Copied to clipboard"
              : copyStatus === "error"
                ? "Copy unavailable. Select the snippet text to copy it."
                : ""}
          </span>
        </div>
      </div>
    </div>
  );
}
