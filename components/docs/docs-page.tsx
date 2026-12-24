"use client";

import { ViewTransition, useId, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { BracketsCurly, Check, Copy, Key, X } from "@phosphor-icons/react";
import TopologyIcon from "@/components/dashboard/topology-icon";
import { agentSnippet, cliSnippet, coreGuides, frameworks } from "@/lib/docs/content";
import FrameworkIcon from "./framework-icon";
import styles from "./docs-page.module.css";

type Article = { title: string; subtitle: string; paragraphs: readonly string[]; reference?: string };

export default function DocsPage() {
  const [tab, setTab] = useState(0);
  const [copyStatus, setCopyStatus] = useState("");
  const [article, setArticle] = useState<Article | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const snippetContent = useRef<HTMLDivElement>(null);
  const [snippetHeight, setSnippetHeight] = useState<number>();
  useLayoutEffect(() => {
    const content = snippetContent.current;
    if (!content) return;
    const observer = new ResizeObserver(() => {
      setSnippetHeight(content.getBoundingClientRect().height);
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, []);
  const id = useId();
  const snippet = tab === 0 ? agentSnippet : cliSnippet;
  function show(next: Article) { setArticle(next); dialog.current?.showModal(); }
  async function copy() {
    try { await navigator.clipboard.writeText(snippet); setCopyStatus("Copied to clipboard"); }
    catch { setCopyStatus("Copy unavailable. Select the snippet text to copy it."); }
  }
  return <div className={styles.page} data-docs-page>
    <main>
      <section id="hero-docs" className={styles.hero}><div className={styles.heroInner}>
        <ViewTransition name="auth-form" default="none" share={{ "site-navigation": "site-heading-morph", default: "none" }} enter={{ "site-navigation": "site-heading-morph", default: "none" }} exit={{ "site-navigation": "site-heading-morph", default: "none" }}><div className={styles.intro}><h1>Pollybase Docs</h1><p>Learn how to get up and running with Pollybase through tutorials, APIs and platform resources.</p><div className={styles.ctas}><a className={styles.primary} href="#frameworks">Browse frameworks</a><a href="#guides">Core guides</a></div></div></ViewTransition>
        <div id="quickstart" className={styles.quickstart}><div className={styles.snippetHeader}><div role="tablist" aria-label="Setup snippet">{["Agent Prompt", "JavaScript SDK"].map((label,index) => <button type="button" role="tab" key={label} ref={node => { tabs.current[index] = node; }} id={`${id}-tab-${index}`} aria-controls={`${id}-panel-${index}`} aria-selected={tab === index} tabIndex={tab === index ? 0 : -1} onClick={() => { setTab(index); setCopyStatus(""); }} onKeyDown={event => {
          let next = index;
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") next = 1 - index;
          else if (event.key === "Home") next = 0;
          else if (event.key === "End") next = 1;
          else return;
          event.preventDefault(); setTab(next); setCopyStatus(""); tabs.current[next]?.focus();
        }}>{label}</button>)}</div><button type="button" aria-label="Copy snippet" onClick={copy}>{copyStatus === "Copied to clipboard" ? <Check size={15} /> : <Copy size={15} />}</button></div>
          <div className={styles.snippetBody} style={{ height: snippetHeight }}><div ref={snippetContent}>
          {[agentSnippet,cliSnippet].map((text,index) => <div className={styles.snippetPanel} role="tabpanel" data-mode={index === 0 ? "agent" : "cli"} id={`${id}-panel-${index}`} aria-labelledby={`${id}-tab-${index}`} hidden={tab !== index} key={index} tabIndex={0}><pre><code>{text}</code></pre></div>)}
          <p className={styles.snippetNote}>{tab === 1 ? "Install the supplied SDK folder or private archive first. Run on Node.js 20.3+ with a gateway:read cluster key." : "Paste into your coding assistant after adding the Pollybase SDK to your server project."}</p><span className={styles.copyStatus} role="status">{copyStatus}</span>
          </div></div>
        </div>
      </div></section>
      <div className={styles.container}>
        <section id="guides" className={styles.guides} aria-label="Core guides">{coreGuides.map((guide) => <button key={guide.id} type="button" onClick={() => show({ title: guide.title, subtitle: "Core guide", paragraphs: guide.paragraphs })}><span>{guide.id === "topology" ? <TopologyIcon /> : guide.id === "authentication" ? <Key size={18} /> : <BracketsCurly size={18} />}<strong>{guide.title}</strong></span><p>{guide.description}</p></button>)}</section>
        <section id="frameworks" className={styles.frameworks} aria-labelledby="framework-heading"><header><div><h2 id="framework-heading">Connect a framework</h2><p>Start with a quickstart guide to connect your project in minutes.</p></div><span>{frameworks.length} integrations</span></header>
          {([{ name: "Web", description: "Browser & SSR frameworks" }, { name: "Mobile", description: "Native & cross-platform SDKs" }, { name: "Backend", description: "Server-side integrations" }] as const).map(group => {
            const items = frameworks.filter(item => item.group === group.name);
            if (!items.length) return null;
            return <section className={styles.group} key={group.name} aria-label={`${group.name} frameworks`}><div><h3>{group.name}</h3><p>{group.description}</p></div><div className={styles.cards}>{items.map(item => <button type="button" key={item.id} onClick={() => show({ title: `${item.name} quickstart`, subtitle: item.sdk, reference: item.example, paragraphs: [
              item.guide,
              item.sdk.startsWith("@pollybase/") ? "Install the local @pollybase/sdk archive from sdk/dist together with the matching framework archive. Vite only needs the core SDK." : "Use the local package and example from the SDK folder.",
              group.name === "Mobile" ? "Use a short-lived application session token with your HTTPS /api/items route. Verify the token and authorize each request on the server." : "Choose a table and explicitly allow only the rows and fields your users can read.",
              "Keep cluster keys on the server."
            ] })}><span className={styles.frameworkIcon}><FrameworkIcon id={item.id} /></span><span><strong>{item.name}</strong><code>{item.sdk}</code></span></button>)}</div></section>;
          })}
        </section>
      </div>
    </main>
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={`${id}-article-title`} onClick={event => { if (event.target === event.currentTarget) { const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.current?.close(); } }}><header><div><span>{article?.subtitle}</span><h2 id={`${id}-article-title`}>{article?.title}</h2></div><button type="button" aria-label="Close documentation" onClick={() => dialog.current?.close()}><X size={20} /></button></header><div className={styles.article}>{article?.reference && <code>{article.reference}</code>}{article?.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}</div><footer><button type="button" onClick={() => dialog.current?.close()}>Close guide</button><Link className={styles.primary} href="/authenticate/login" onClick={() => dialog.current?.close()}>Open dashboard</Link></footer></dialog>
  </div>;
}




