"use client";

import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { CaretDown, User, X } from "@phosphor-icons/react";
import { getServerThemeSnapshot, readThemeSnapshot, setThemePreference, subscribeTheme, type ThemePreference } from "@/lib/dashboard/theme";
import Brand from "@/components/brand/polybase-brand";
import { useSiteActions } from "@/components/site/site-shell";
import { clusterPath, validateClusterDraft, type ClusterDraft } from "@/lib/dashboard/cluster-config";
import styles from "./cluster-dashboard.module.css";
import DashboardTools from "./dashboard-tools";
import WorkspaceSwitcher from "./workspace-switcher";
import ConnectionIcon from "./connection-icon";
import NavigationIcon from "./navigation-icon";
import motion from "./navigation-motion.module.css";
import workspaceStyles from "./cluster-workspace.module.css";
import { workspacePath } from "@/lib/dashboard/cluster-config";

type DashboardState = { userId: string; drafts: ClusterDraft[]; addDraft: (draft: ClusterDraft) => string | null };
const DashboardContext = createContext<DashboardState | null>(null);

export function useDashboard() {
  const context = useContext(DashboardContext);
  if (!context) throw new Error("Dashboard context is required");
  return context;
}

export default function DashboardShell({ userId, children }: { userId: string; children: ReactNode }) {
  const { open } = useSiteActions();
  const router = useRouter();
  const params = useParams();
  const search = useSearchParams();
  const clusterId = typeof params.clusterId === "string" ? params.clusterId : null;
  const [accountOpen, setAccountOpen] = useState(false);
  const [drafts, setDrafts] = useState<ClusterDraft[]>([]);
  const theme = useSyncExternalStore(subscribeTheme, readThemeSnapshot, getServerThemeSnapshot);
  const [preference, resolvedTheme] = theme.split(":");
  useEffect(() => {
    // Read the current store rather than the hydration fallback.
    document.documentElement.dataset.dashboardTheme = readThemeSnapshot().split(":")[1];
  }, [theme]);
  useEffect(() => () => { delete document.documentElement.dataset.dashboardTheme; }, []);
  const account = useRef<HTMLDivElement>(null);
  const accountButton = useRef<HTMLButtonElement>(null);
  const signOutDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!accountOpen) return;
    function dismissOutside(event: Event) {
      if (event.target instanceof Node && !account.current?.contains(event.target)) setAccountOpen(false);
    }
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setAccountOpen(false);
      accountButton.current?.focus({ preventScroll: true });
    }
    document.addEventListener("pointerdown", dismissOutside, true);
    document.addEventListener("focusin", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside, true);
      document.removeEventListener("focusin", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [accountOpen]);

  function addDraft(draft: ClusterDraft) {
    const error = validateClusterDraft(draft);
    if (error) return error;
    if (drafts.some(item => item.name.toLowerCase() === draft.name.toLowerCase())) return "A cluster with this name already exists.";
    // Retain only these non-secret configuration fields in this UI session.
    setDrafts(previous => [...previous, { name: draft.name, plan: draft.plan, topology: draft.topology, audience: draft.audience, useCase: draft.useCase, provider: draft.provider }]);
    return null;
  }

  return <DashboardContext.Provider value={{ userId, drafts, addDraft }}><div className={styles.page} data-dashboard-root data-theme={resolvedTheme}>
    <header className={styles.header} data-dashboard-header>
      <div className={styles.identity}><Brand /><span className={styles.separator}>/</span>{clusterId ? <><WorkspaceSwitcher clusterId={clusterId} /><Link className={workspaceStyles.headerConnect} href={workspacePath(userId, clusterId, "connect") + (search.get("preview") === "connected" ? "&preview=connected" : "")}><ConnectionIcon />Connect database</Link></> : <Link href={clusterPath(userId)} className={styles.pageLabel}>Dashboard</Link>}</div>
      <div className={styles.actions}>
        <nav className={styles.shortcutDock} aria-label="Dashboard shortcuts">
          <DashboardTools />
          <button className={`${styles.iconButton} ${motion.trigger}`} type="button" aria-label="Documentation" onClick={() => open("docs")}><NavigationIcon name="docs" size={17} /><span>Docs</span></button>
        </nav>
        <Link href="/pricing" scroll={false} className={styles.upgrade}>Upgrade</Link>
        <div ref={account} className={styles.account}>
          <button ref={accountButton} className={styles.accountButton} type="button" aria-label={`Account: ${userId}`} aria-expanded={accountOpen} aria-controls={accountOpen ? "dashboard-account-dropdown" : undefined} onClick={() => setAccountOpen(!accountOpen)}><span><User size={15} aria-hidden="true" /></span><b>{userId}</b><CaretDown size={12} /></button>
          {accountOpen && <div id="dashboard-account-dropdown" className={styles.accountMenu}>
            <span>Current workspace</span><strong>{userId}</strong>
            <div className={styles.accountLinks}>
              <Link href={`/dashboard/${userId}/account`} className={motion.trigger} onClick={() => setAccountOpen(false)}><NavigationIcon name="account" size={16} /><span>Account</span></Link>
              <button type="button" className={motion.trigger} onClick={() => setAccountOpen(false)}><NavigationIcon name="previews" size={16} /><span>Feature previews</span></button>
              <button type="button" className={motion.trigger} onClick={() => setAccountOpen(false)}><NavigationIcon name="changelog" size={16} /><span>Changelog</span></button>
            </div>
            <div className={styles.appearance} role="group" aria-label="Appearance">
              <span>Appearance</span>
              {([{ value: "light", label: "Light mode", icon: "light" }, { value: "dark", label: "Dark mode", icon: "dark" }, { value: "system", label: "System", icon: "system" }] as const).map(({ value, label, icon }) => <button key={value} type="button" className={motion.trigger} aria-pressed={preference === value} onClick={() => setThemePreference(value as ThemePreference)}><NavigationIcon name={icon} size={16} /><span>{label}</span><i aria-hidden="true">{preference === value ? "✓" : ""}</i></button>)}
            </div>
            <button type="button" className={`${styles.signOut} ${motion.trigger}`} onClick={() => { setAccountOpen(false); signOutDialog.current?.showModal(); }}><NavigationIcon name="signout" size={16} />Sign out</button>
          </div>}
        </div>
      </div>
    </header>{children}
    <dialog ref={signOutDialog} className={styles.signOutDialog} aria-labelledby="sign-out-title" onClick={event => { if (event.target === event.currentTarget) signOutDialog.current?.close(); }}>
      <header className={styles.signOutHeader}>
        <h2 id="sign-out-title">Sign out</h2>
        <button type="button" aria-label="Close confirmation" onClick={() => signOutDialog.current?.close()}><X size={16} /></button>
      </header>
      <p className={styles.signOutBody}>Are you sure you want to sign out of <strong>{userId}</strong>? Any unsaved UI session drafts will be cleared.</p>
      <footer className={styles.signOutFooter}>
        <button type="button" className={styles.signOutCancel} onClick={() => signOutDialog.current?.close()}>Cancel</button>
        <button type="button" className={styles.signOutConfirm} onClick={() => { signOutDialog.current?.close(); setDrafts([]); router.push("/authenticate/login"); }}>Sign out</button>
      </footer>
    </dialog>
  </div></DashboardContext.Provider>;
}

