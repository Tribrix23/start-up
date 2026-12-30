"use client";

import Link from "next/link";
import DocsSidebar from "./docs-sidebar";
import { ExplainWithChatGPT } from "./explain-with-chatgpt";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  CaretDown,
  Check,
  Copy,
  ListBullets,
  Stack,
  WarningCircle,
} from "@phosphor-icons/react";
import { useSiteActions } from "@/components/site/site-shell";
import s from "./getting-started.module.css";

export function pageText() {
  const blocks = document.querySelectorAll(
    "article[data-guide] :is(h1,h2,p,li,pre,summary,figcaption)",
  );
  return Array.from(blocks, (block) => {
    const text = block.textContent;
    switch (block.tagName) {
      case "PRE":
        return "```" + (block.getAttribute("data-language") ?? "") + "\n" + text + "\n```";
      case "H1":
        return "# " + text;
      case "H2":
        return "## " + text;
      case "SUMMARY":
        return "### " + text;
      case "LI":
        return (
          (block.parentElement?.tagName === "OL"
            ? Array.from(block.parentElement.children).indexOf(block) + 1 + ". "
            : "- ") + text
        );
      default:
        return text;
    }
  }).join("\n\n");
}

export function CopyButton({ snippet }: { snippet?: string } = {}) {
  const [state, setState] = useState<"idle" | "success" | "error">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const Icon = state === "success" ? Check : state === "error" ? WarningCircle : Copy;
  const label =
    state === "success"
      ? "Copied"
      : state === "error"
        ? "Copy failed"
        : snippet !== undefined
          ? "Copy code"
          : "Copy page";
  return (
    <button
      type="button"
      className={s.copy}
      aria-live="polite"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(snippet ?? pageText());
          setState("success");
        } catch {
          setState("error");
        }
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setState("idle"), 2200);
      }}
    >
      <Icon key={state} size={15} />
      {label}
    </button>
  );
}

type Entry = { id: string; title: string };
export function ReaderLayout({
  current,
  entries,
  children,
}: {
  current: string;
  entries: Entry[];
  children: ReactNode;
}) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const headings = entries.map(({ id }) => document.getElementById(id));
    const update = () => {
      let current = 0;
      const threshold = Math.max(152, window.innerHeight * 0.26);
      headings.forEach((node, i) => {
        if (node && node.getBoundingClientRect().top <= threshold) current = i;
      });
      if (
        window.scrollY > 0 &&
        window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
      ) {
        // On tall screens, several anchors can land at the same final scroll position.
        const linked = entries.findIndex(({ id }) => "#" + id === window.location.hash);
        const target = headings[linked];
        current = entries.length - 1;
        if (target) {
          const padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
          const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
          if (target.getBoundingClientRect().top >= padding + margin - 1) current = linked;
        }
      }
      setActive(current);
    };
    update();
    // Opening an answer can move later headings without scrolling the document.
    const observer = new ResizeObserver(update);
    const article = headings[0];
    if (article) observer.observe(article);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("hashchange", update);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("hashchange", update);
      window.removeEventListener("resize", update);
    };
  }, [entries]);

  return (
    <main className={s.page} data-docs-page>
      <DocsSidebar current={current} />
      {children}
      <aside className={s.rail}>
        <DocsSidebar mobile current={current} />
        <Outline entries={entries} active={active} />
        <ClusterLink />
        <div className={s.desktopExplain}>
          <ExplainWithChatGPT key={current} current={current} getText={pageText} />
        </div>
      </aside>
      <div className={s.mobileExplain}>
        <ExplainWithChatGPT key={`${current}-mobile`} current={current} getText={pageText} />
      </div>
    </main>
  );
}

function Outline({ entries, active }: { entries: Entry[]; active: number }) {
  const [expanded, setExpanded] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!expanded) return;
    function dismiss(event: PointerEvent) {
      if (!nav.current?.contains(event.target as Node)) setExpanded(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [expanded]);

  return (
    <nav
      aria-label="On this page"
      className={s.outline}
      ref={nav}
      onKeyDown={(e) => {
        if (expanded && e.key === "Escape") {
          setExpanded(false);
          trigger.current?.focus();
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setExpanded(false);
      }}
    >
      <h2>On this page</h2>
      <button
        type="button"
        ref={trigger}
        aria-expanded={expanded}
        aria-controls="doc-outline"
        onClick={() => setExpanded(!expanded)}
      >
        <ListBullets size={17} />
        On this page <CaretDown size={14} />
      </button>
      <div id="doc-outline" data-expanded={expanded}>
        <span className={s.marker} style={{ transform: "translateY(" + active * 100 + "%)" }} />
        {entries.map(({ id, title }, i) => (
          <Link
            href={"#" + id}
            key={id}
            aria-current={i === active ? "location" : undefined}
            onClick={() => setExpanded(false)}
          >
            {title}
          </Link>
        ))}
      </div>
    </nav>
  );
}

function ClusterLink() {
  const { user, open } = useSiteActions();
  return (
    <div className={s.callout}>
      <Stack size={26} weight="duotone" />
      <strong>Try Pollybase</strong>
      <p>Follow along in your own workspace.</p>
      <button type="button" onClick={() => open("start")}>
        {user ? "Open cluster" : "Create a cluster"}
        <ArrowRight size={14} />
      </button>
    </div>
  );
}
