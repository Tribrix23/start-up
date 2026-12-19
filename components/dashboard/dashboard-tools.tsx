"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ChatText, CheckCircle, MagnifyingGlass, X } from "@phosphor-icons/react";
import { useDashboard } from "./dashboard-shell";
import { clusterPath } from "@/lib/dashboard/cluster-config";
import { blueprints } from "@/lib/dashboard/blueprints";
import styles from "./dashboard-tools.module.css";

export default function DashboardTools() {
  const { userId, drafts } = useDashboard();
  const router = useRouter();
  const search = useRef<HTMLDialogElement>(null);
  const feedback = useRef<HTMLDialogElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const feedbackInput = useRef<HTMLTextAreaElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState(false);
  const base = clusterPath(userId);
  const entries = [
    { title: "Documentation", detail: "Guides and framework references", href: "/docs" },
    { title: "Your clusters", detail: "Dashboard", href: base },
    { title: "Create a new cluster", detail: "Cluster setup", href: `${base}/new` },
    { title: "Connect via CLI", detail: "Terminal connection", href: `${base}/connect-cli` },
    ...blueprints.map(item => ({ title: item.name, detail: "Blueprint", href: `${base}/blueprints/${item.slug}` })),
    ...drafts.map(item => ({ title: item.name, detail: `${item.plan} · Cluster draft`, href: base })),
    { title: "Pricing and plans", detail: "Compare plans", href: "/pricing" },
  ];
  const results = entries.filter(item => `${item.title} ${item.detail}`.toLowerCase().includes(query.trim().toLowerCase()));
  const selected = Math.min(active, Math.max(0, results.length - 1));

  function openSearch() {
    feedback.current?.close();
    setQuery(""); setActive(0);
    search.current?.showModal();
    searchInput.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" && !event.altKey) {
        event.preventDefault();
        if (search.current?.open) search.current.close();
        else { feedback.current?.close(); setQuery(""); setActive(0); search.current?.showModal(); searchInput.current?.focus({ preventScroll: true }); }
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  function saveFeedback(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (message.trim()) setSaved(true);
  }

  return <>
    <div className={styles.tools}>
      <button className={styles.feedbackTrigger} type="button" onClick={() => { search.current?.close(); feedback.current?.showModal(); if (!saved) feedbackInput.current?.focus({ preventScroll: true }); }} aria-label="Feedback"><ChatText size={17} /><span>Feedback</span></button>
      <button className={styles.searchTrigger} type="button" aria-label="Search dashboard" aria-keyshortcuts="Control+K Meta+K" onClick={openSearch}><MagnifyingGlass size={16} /><span>Search...</span><kbd>Ctrl K</kbd></button>
    </div>
    <dialog ref={search} className={styles.searchDialog} aria-labelledby="dashboard-search-title" onClick={event => { if (event.target === event.currentTarget) search.current?.close(); }}>
      <div className={styles.searchHeader}><MagnifyingGlass size={19} /><h2 id="dashboard-search-title" className={styles.srOnly}>Search dashboard</h2><input ref={searchInput} aria-label="Search pages and cluster drafts" placeholder="Search pages, blueprints, and clusters..." maxLength={100} value={query} onChange={event => { setQuery(event.target.value); setActive(0); }} onKeyDown={event => {
        if (event.key === "ArrowDown") { event.preventDefault(); setActive(Math.min(selected + 1, results.length - 1)); }
        if (event.key === "ArrowUp") { event.preventDefault(); setActive(Math.max(0, selected - 1)); }
        if (event.key === "Enter" && results[selected]) { event.preventDefault(); search.current?.close(); router.push(results[selected].href); }
      }} /><button type="button" aria-label="Close search" onClick={() => search.current?.close()}><X size={18} /></button></div>
      <div className={styles.results}><span className={styles.resultsLabel}>{query ? `${results.length} results` : "QUICK NAVIGATION"}</span><ul>{results.map((item, index) => <li key={`${item.title}-${index}`}><Link href={item.href} className={index === selected ? styles.selected : ""} onFocus={() => setActive(index)} onMouseEnter={() => setActive(index)} onClick={() => search.current?.close()}><div><strong>{item.title}</strong><span>{item.detail}</span></div><ArrowRight size={15} /></Link></li>)}</ul>{results.length === 0 && <p className={styles.empty} role="status">No matches. Try “cluster”, “CLI”, or a blueprint name.</p>}</div>
      <footer className={styles.searchFooter}><span>↑ ↓ to navigate · Enter to open</span><span>Esc to close</span></footer>
    </dialog>
    <dialog ref={feedback} className={styles.feedbackDialog} aria-labelledby="dashboard-feedback-title" onClick={event => { if (event.target === event.currentTarget) feedback.current?.close(); }}>
      <header className={styles.feedbackHeader}><h2 id="dashboard-feedback-title">Feedback</h2><button type="button" aria-label="Close feedback" onClick={() => feedback.current?.close()}><X size={18} /></button></header>
      {saved ? <div className={styles.saved} role="status"><CheckCircle size={30} /><h3>Feedback saved</h3><p>Your note is kept in this UI session. It hasn’t been sent to a server.</p><button type="button" onClick={() => { setSaved(false); setMessage(""); }}>Write another note</button></div> : <form onSubmit={saveFeedback}><p>What could we improve about your Pollybase experience?</p><label htmlFor="feedback-category">Category</label><select id="feedback-category"><option>Suggestion</option><option>Something isn’t working</option><option>General feedback</option></select><label htmlFor="feedback-message">Your feedback</label><textarea id="feedback-message" ref={feedbackInput} value={message} maxLength={2000} required minLength={3} rows={5} placeholder="Share your thoughts..." onChange={event => setMessage(event.target.value)} /><div className={styles.feedbackFooter}><span>{message.length}/2000</span><button type="submit" disabled={message.trim().length < 3}>Save feedback</button></div></form>}
    </dialog>
  </>;
}
