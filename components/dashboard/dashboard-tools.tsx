"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "./workspace-link";
import NavigationIcon from "./navigation-icon";
import motion from "./navigation-motion.module.css";
import { settingsSections, selectedSettingsIndex, selectSettingsSection } from "./settings-navigation";
import { workspaceNavigation } from "./workspace-navigation";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { ArrowRight, BookOpen, Check, Lifebuoy, SquaresFour, TerminalWindow, PlusCircle, TreeStructure, ChatText, CheckCircle, MagnifyingGlass, X } from "@phosphor-icons/react";
import { useDashboard } from "./dashboard-shell";
import { clusterPath, workspacePath } from "@/lib/dashboard/cluster-config";
import { blueprints } from "@/lib/dashboard/blueprints";
import styles from "./dashboard-tools.module.css";

export default function DashboardTools({ workspaceId, onDocs, setDockTarget }: { setDockTarget: (node: HTMLDivElement | null) => void; workspaceId: string | null; onDocs: () => void }) {
  const menu = useRef<HTMLDialogElement>(null);
  const contextSheet = useRef<HTMLDialogElement>(null);
  const help = useRef<HTMLDialogElement>(null);
  const params = useSearchParams();
  const pathname = usePathname();
  const view = params.get("") ?? params.get("view") ?? "home";
  const inSettings = !!workspaceId && view === "settings";
  const inAccount = pathname.endsWith("/account");
  // Reserve the middle slot before the page portals its actions into the sheet.
  // Monitoring supplies actions only when it has databases.
  const hasDock = inAccount || inSettings || (!!workspaceId &&
    ["automation", "cron", "data", "events", "operations", "policies", "topology"].includes(view));
  const dockLabel = inAccount ? "Account" : { settings: "Configure", topology: "Actions", policies: "Policies" }[view] ?? "Views";
  const activeSection = selectedSettingsIndex(params);
  const current = workspaceNavigation.find(item => item.id === (view === "connect" ? "databases" : view)) ?? workspaceNavigation[0];
  const preview = params.get("preview") === "connected" ? "&preview=connected" : "";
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

  function openFeedback() {
    help.current?.close();
    search.current?.close();
    feedback.current?.showModal();
    if (!saved) feedbackInput.current?.focus({ preventScroll: true });
  }

  function openSearch() {
    menu.current?.close();
    feedback.current?.close();
    setQuery(""); setActive(0);
    search.current?.showModal();
    searchInput.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" && !event.altKey) {
        event.preventDefault();
        menu.current?.close();
        contextSheet.current?.close();
        help.current?.close();
        if (search.current?.open) search.current.close();
        else { feedback.current?.close(); setQuery(""); setActive(0); search.current?.showModal(); searchInput.current?.focus({ preventScroll: true }); }
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 761px)");
    function dismiss() {
      menu.current?.close();
      contextSheet.current?.close();
      help.current?.close();
    }
    dismiss();
    wide.addEventListener("change", dismiss);
    return () => wide.removeEventListener("change", dismiss);
  }, [pathname, params]);

  function saveFeedback(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (message.trim()) setSaved(true);
  }

  return <>
    <div className={styles.tools}>
      <button className={styles.feedbackTrigger} type="button" onClick={openFeedback} aria-label="Feedback"><ChatText size={17} /><span>Feedback</span></button>
      <button className={styles.searchTrigger} type="button" aria-label="Search dashboard" aria-keyshortcuts="Control+K Meta+K" onClick={openSearch}><MagnifyingGlass size={16} /><span>Search...</span><kbd>Ctrl K</kbd></button>
    </div>
    <div className={styles.mobileTools} data-context={hasDock}>
      <button type="button" aria-haspopup="dialog" onClick={() => menu.current?.showModal()}><SquaresFour weight="duotone" size={23} />Menu</button>
      <button type="button" className={styles.contextButton} aria-haspopup="dialog" onClick={() => contextSheet.current?.showModal()}>
        <NavigationIcon name={inAccount ? "account" : inSettings ? "general" : current.id} size={22} />{dockLabel}
      </button>
      <button type="button" className={styles.mobileSearch} aria-haspopup="dialog" onClick={openSearch}><MagnifyingGlass weight="bold" size={21} />Search</button>
      <button type="button" aria-haspopup="dialog" onClick={() => help.current?.showModal()}><Lifebuoy weight="duotone" size={23} />Help</button>
    </div>
    <dialog ref={contextSheet} className={styles.sheet} aria-labelledby="workspace-actions-title"
      onClick={event => { if (event.target === event.currentTarget) contextSheet.current?.close(); }}>
      <div>
        <header>
          <h2 id="workspace-actions-title">{inAccount ? "Account settings" : inSettings ? "Configuration" : view === "topology" ? "Topology actions" : current.label}</h2>
          <button type="button" aria-label={inSettings ? "Close configuration" : "Close actions"} onClick={() => contextSheet.current?.close()}><X size={19} /></button>
        </header>
        <div className={styles.dockTarget} ref={setDockTarget} />
        {inSettings && settingsSections.map(({ id, label }, index) =>
          <button key={id} type="button" className={motion.trigger} data-icon-motion={id}
            aria-current={index === activeSection ? "page" : undefined}
            onClick={() => {
              contextSheet.current?.close();
              selectSettingsSection(index);
              window.scrollTo({ top: 0, behavior: "instant" });
            }}>
            <NavigationIcon name={id} /><span>{label}</span>
            {index === activeSection && <Check className={styles.currentCheck} size={17} weight="bold" aria-hidden="true" />}
          </button>
        )}
      </div>
    </dialog>
    <dialog ref={menu} className={styles.sheet} aria-labelledby="dashboard-menu-title" onClick={event => { if (event.target === event.currentTarget) menu.current?.close(); }}>
      <div>
        <header><h2 id="dashboard-menu-title">{workspaceId ? "Workspace" : "Dashboard"}</h2><button type="button" aria-label="Close menu" onClick={() => menu.current?.close()}><X size={19} /></button></header>
        <button className={styles.menuSearch} type="button" onClick={openSearch} aria-haspopup="dialog"><MagnifyingGlass size={18} />Search dashboard</button>
        {workspaceId && <div className={styles.sections}>
          {workspaceNavigation.map(({ id, label }) =>
            <Link key={id} className={motion.trigger} data-icon-motion={id} href={workspacePath(userId, workspaceId, id) + (id === "policies" ? "&option=sharding" : "") + preview}
              aria-current={id === current.id ? "page" : undefined} onClick={() => menu.current?.close()}>
              <NavigationIcon name={id} /><span>{label}</span>
            </Link>
          )}
        </div>}
        <Link href={base} aria-current={pathname === base ? "page" : undefined} onClick={() => menu.current?.close()}><TreeStructure size={20} />Your clusters</Link>
        {!workspaceId && <>
          <Link href={base + "/new"} onClick={() => menu.current?.close()}><PlusCircle size={20} />New cluster</Link>
          <Link href={base + "/connect-cli"} onClick={() => menu.current?.close()}><TerminalWindow size={20} />Connect via CLI</Link>
        </>}
      </div>
    </dialog>
    <dialog ref={help} className={styles.sheet} aria-labelledby="dashboard-help-title" onClick={event => { if (event.target === event.currentTarget) help.current?.close(); }}>
      <div>
        <header><h2 id="dashboard-help-title">Help</h2><button type="button" aria-label="Close help" onClick={() => help.current?.close()}><X size={19} /></button></header>
        <button type="button" onClick={() => { help.current?.close(); onDocs(); }}><BookOpen size={21} />Documentation</button>
        <button type="button" onClick={openFeedback}><ChatText size={21} />Feedback</button>
      </div>
    </dialog>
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
