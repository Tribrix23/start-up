"use client";

import { ViewTransition, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { BracketsCurly, Check, Copy, Key, MagnifyingGlass, X } from "@phosphor-icons/react";
import TopologyIcon from "@/components/dashboard/topology-icon";
import { agentSnippet, cliSnippet, coreGuides, frameworks } from "@/lib/docs/content";
import FrameworkIcon from "./framework-icon";
import styles from "./docs-page.module.css";

type Article = { title: string; subtitle: string; paragraphs: readonly string[]; reference?: string };
type GroupFilter = "All" | "Web" | "Mobile" | "Backend";

const GROUPS = [
  { name: "Web", description: "Browser & SSR frameworks" },
  { name: "Mobile", description: "Native & cross-platform SDKs" },
  { name: "Backend", description: "Server-side integrations" },
] as const;

export default function DocsPage() {
  const [tab, setTab] = useState(0);
  const [copyStatus, setCopyStatus] = useState("");
  const [article, setArticle] = useState<Article | null>(null);
  const [groupFilter, setGroupFilter] = useState<GroupFilter>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const id = useId();
  const snippet = tab === 0 ? agentSnippet : cliSnippet;

  useEffect(() => () => { if (copyTimer.current) clearTimeout(copyTimer.current); }, []);

  function show(next: Article) { setArticle(next); dialog.current?.showModal(); }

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

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredFrameworks = frameworks.filter(item => {
    if (groupFilter !== "All" && item.group !== groupFilter) return false;
    if (!normalizedQuery) return true;
    return `${item.name} ${item.package} ${item.group}`.toLowerCase().includes(normalizedQuery);
  });

  return <div className={styles.page} data-docs-page>
    <main>
      <section id="hero-docs" className={styles.hero}><div className={styles.heroInner}>
        <ViewTransition name="auth-form" default="none" share={{ "site-navigation": "site-heading-morph", default: "none" }} enter={{ "site-navigation": "site-heading-morph", default: "none" }} exit={{ "site-navigation": "site-heading-morph", default: "none" }}><div className={styles.intro}><h1>Pollybase Docs</h1><p>Learn how to get up and running with Pollybase through guides, cluster configuration references, and platform integrations.</p><div className={styles.ctas}><a className={styles.primary} href="#frameworks">Browse frameworks</a><a href="#guides">Core guides</a></div></div></ViewTransition>
        <div id="quickstart" className={styles.quickstart}><div className={styles.snippetHeader}><div role="tablist" aria-label="Setup snippet">{["Agent Prompt", "CLI"].map((label, index) => <button type="button" role="tab" key={label} ref={node => { tabs.current[index] = node; }} id={`${id}-tab-${index}`} aria-controls={`${id}-panel-${index}`} aria-selected={tab === index} tabIndex={tab === index ? 0 : -1} onClick={() => { setTab(index); setCopyStatus(""); }} onKeyDown={event => {
          let next = index;
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") next = 1 - index;
          else if (event.key === "Home") next = 0;
          else if (event.key === "End") next = 1;
          else return;
          event.preventDefault(); setTab(next); setCopyStatus(""); tabs.current[next]?.focus();
        }}>{label}</button>)}</div><button type="button" aria-label={copyStatus === "Copied to clipboard" ? "Copied snippet" : "Copy snippet"} onClick={copy}>{copyStatus === "Copied to clipboard" ? <Check size={16} /> : <Copy size={16} />}</button></div>
          {[agentSnippet, cliSnippet].map((text, index) => <div className={styles.snippetPanel} role="tabpanel" data-mode={index === 0 ? "agent" : "cli"} id={`${id}-panel-${index}`} aria-labelledby={`${id}-tab-${index}`} hidden={tab !== index} key={index} tabIndex={0}><pre><code>{text}</code></pre></div>)}
          <p className={styles.snippetNote}>{tab === 1 ? "Illustrative CLI reference. Verify local CLI build or published package availability before running against production." : "Paste into your coding agent or follow these steps directly inside the Pollybase dashboard."}</p><span className={styles.copyStatus} role="status">{copyStatus}</span>
        </div>
      </div></section>
      <div className={styles.container}>
        <section id="guides" className={styles.guides} aria-label="Core guides">{coreGuides.map((guide) => <button key={guide.id} type="button" onClick={() => show({ title: guide.title, subtitle: "Core guide", paragraphs: guide.paragraphs })}><span>{guide.id === "topology" ? <TopologyIcon /> : guide.id === "authentication" ? <Key size={18} /> : <BracketsCurly size={18} />}<strong>{guide.title}</strong></span><p>{guide.description}</p></button>)}</section>
        <section id="frameworks" className={styles.frameworks} aria-labelledby="framework-heading">
          <header>
            <div><h2 id="framework-heading">Connect a framework</h2><p>Start with a quickstart reference to connect your application to Pollybase.</p></div>
            <span>{filteredFrameworks.length} {filteredFrameworks.length === 1 ? "integration" : "integrations"}</span>
          </header>
          <div className={styles.filterBar}>
            <div className={styles.filterPills} role="group" aria-label="Filter frameworks by platform">
              {(["All", "Web", "Mobile", "Backend"] as const).map(option => (
                <button key={option} type="button" aria-pressed={groupFilter === option} onClick={() => setGroupFilter(option)}>{option}</button>
              ))}
            </div>
            <label className={styles.filterSearch}>
              <MagnifyingGlass size={15} aria-hidden="true" />
              <input type="search" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="Filter frameworks..." aria-label="Filter frameworks" maxLength={80} />
            </label>
          </div>
          {filteredFrameworks.length === 0 ? (
            <div className={styles.emptyFilter} role="status">
              <p>No frameworks match &ldquo;{searchQuery.trim()}&rdquo;.</p>
              <button type="button" onClick={() => { setSearchQuery(""); setGroupFilter("All"); }}>Reset filters</button>
            </div>
          ) : GROUPS.map(group => {
            const items = filteredFrameworks.filter(item => item.group === group.name);
            if (!items.length) return null;
            return <section className={styles.group} key={group.name} aria-label={`${group.name} frameworks`}><div><h3>{group.name}</h3><p>{group.description}</p></div><div className={styles.cards}>{items.map(item => <button type="button" key={item.id} onClick={() => show({ title: `${item.name} quickstart`, subtitle: `${group.name} · SDK integration reference`, reference: item.package, paragraphs: [`${item.package} is the planned ${item.name} SDK integration package. Verify package availability and version compatibility before installing.`, "First, create a cluster in your dashboard, register your TLS-verified databases under Databases, and generate a scoped cluster API key under Cluster Settings → API Keys.", "Keep database credentials and privileged API keys on your server. Browser and mobile applications should route requests through an appropriately scoped application backend rather than embedding database connection strings in client code."] })}><span className={styles.frameworkIcon}><FrameworkIcon id={item.id} /></span><span><strong>{item.name}</strong><code>{item.package}</code></span></button>)}</div></section>;
          })}
        </section>
      </div>
    </main>
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={`${id}-article-title`} onClick={event => { if (event.target === event.currentTarget) { const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.current?.close(); } }}><header><div><span>{article?.subtitle}</span><h2 id={`${id}-article-title`}>{article?.title}</h2></div><button type="button" aria-label="Close documentation" onClick={() => dialog.current?.close()}><X size={20} /></button></header><div className={styles.article}>{article?.reference && <code>{article.reference}</code>}{article?.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}</div><footer><button type="button" onClick={() => dialog.current?.close()}>Close guide</button><Link className={styles.primary} href="/authenticate/login" onClick={() => dialog.current?.close()}>Open dashboard</Link></footer></dialog>
  </div>;
}
