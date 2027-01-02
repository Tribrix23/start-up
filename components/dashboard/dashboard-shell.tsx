"use client";
import { dashboardFetch, reconnected } from "@/lib/dashboard/dashboard-fetch";

import { ViewTransition, createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "./workspace-link";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { CaretDown, PlayCircle, X } from "@phosphor-icons/react";
import { SignOutScreen } from "@/components/auth/workspace-launch";
import AccountAvatar from "./account-avatar";
import PlanBadge from "./plan-badge";
import { getServerThemeSnapshot, readThemeSnapshot, setThemePreference, subscribeTheme, type ThemePreference } from "@/lib/dashboard/theme";
import { appearanceColors, normalizePreferences, type Preferences } from '@/lib/dashboard/appearance';
import Brand from "@/components/brand/polybase-brand";
import { useSiteActions } from "@/components/site/site-shell";
import { type NewCluster, clusterPath, validateClusterDraft, type ClusterDraft } from "@/lib/dashboard/cluster-config";
import styles from "./cluster-dashboard.module.css";
import DashboardTools from "./dashboard-tools";
import WorkspaceSwitcher from "./workspace-switcher";
import ConnectionIcon from "./connection-icon";
import NavigationIcon from "./navigation-icon";
import motion from "./navigation-motion.module.css";
import workspaceStyles from "./cluster-workspace.module.css";
import { workspacePath } from "@/lib/dashboard/cluster-config";
import type { AuthenticatedUser } from "@/lib/auth/sessions";
import ActionNotice from './action-notice';

type DashboardState = { dockTarget: HTMLDivElement | null; preferences: Preferences; updatePreferences: (patch: Partial<Preferences>) => void; preferencesStatus: string; updateCluster:(id:string,changes:Partial<ClusterDraft>)=>void; removeCluster: (id:string) => void; userId: string; profile: AuthenticatedUser; drafts: ClusterDraft[]; addDraft: (draft: NewCluster, password: string, blueprint?: string) => Promise<string | null> };
const DashboardContext = createContext<DashboardState | null>(null);

export function useDashboard() {
  const context = useContext(DashboardContext);
  if (!context) throw new Error("Dashboard context is required");
  return context;
}

export default function DashboardShell({ userId, profile, avatarUrls = [], children, accountPlan, initialClusters, initialPreferences }: { userId: string; profile: AuthenticatedUser; avatarUrls?: string[]; children: ReactNode; accountPlan: string; initialClusters: ClusterDraft[]; initialPreferences: Preferences }) {
  const [preferences, setPreferences] = useState(initialPreferences);
  const [preferencesStatus, setPreferencesStatus] = useState('');
  const queuedPreferences = useRef(JSON.stringify(initialPreferences));
  const saveQueue = useRef(Promise.resolve());
  function updatePreferences(patch: Partial<Preferences>) {
    setPreferencesStatus('');
    setPreferences(previous => normalizePreferences({ ...previous, ...patch }));
    if (patch.theme) setThemePreference(patch.theme);
  }
  useEffect(() => { setThemePreference(initialPreferences.theme); }, [initialPreferences.theme]);
  useEffect(() => {
    const serialized = JSON.stringify(preferences);
    if (serialized === queuedPreferences.current) return;
    let current = true;
    const timer = window.setTimeout(() => {
      // Returning a slider to its original value must also supersede a pending save.
      queuedPreferences.current = serialized;
      setPreferencesStatus('Saving preferences…');
      saveQueue.current = saveQueue.current.catch(() => {}).then(async () => {
        const response = await dashboardFetch('/api/account/preferences', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: serialized, keepalive: true });
        if (!response.ok) throw new Error('Could not save preferences. Change a setting to retry.');
        if (current) setPreferencesStatus('Preferences saved');
      }).catch(error => {
        if (queuedPreferences.current === serialized) queuedPreferences.current = '';
        if (current) setPreferencesStatus(error.message);
      });
    }, 500);
    return () => { current = false; window.clearTimeout(timer); };
  }, [preferences]);
  const { open } = useSiteActions();
  const params = useParams();
  const pathname = usePathname();
  const inWorkspace = pathname.endsWith("/workspace");
  const search = useSearchParams();
  const clusterId = typeof params.clusterId === "string" ? params.clusterId : null;
  const [dockTarget, setDockTarget] = useState<HTMLDivElement | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [logout, setLogout] = useState<"idle" | "pending" | "complete">("idle");
  const signingOut = logout !== "idle";
  const [signOutError, setSignOutError] = useState("");
  const [drafts, setDrafts] = useState<ClusterDraft[]>(initialClusters);
  const directoryRevision = useRef(0);
  useEffect(() => {
    const base = clusterPath(userId);
    if (signingOut || (pathname !== base && pathname !== base + "/connect-cli")) return;
    let timer: number | undefined;
    let active: AbortController | undefined;

    async function sync() {
      window.clearTimeout(timer);
      if (document.hidden || !navigator.onLine) {
        active?.abort();
        active = undefined;
        return;
      }
      if (active) return;
      const controller = new AbortController();
      active = controller;
      const revision = directoryRevision.current;
      let delay = 10000;
      try {
        const response = await dashboardFetch("/api/clusters", { cache: "no-store", signal: controller.signal });
        if (!response.ok) return;
        const { clusters } = await response.json();
        if (!Array.isArray(clusters) || !clusters.every(item =>
          typeof item?.id === "string" && typeof item.name === "string" && typeof item.plan === "string"
        )) return;
        delay = 3000;
        // A delete completed while this snapshot was in flight.
        if (controller.signal.aborted || revision !== directoryRevision.current) return;
        setDrafts(previous => JSON.stringify(previous) === JSON.stringify(clusters) ? previous : clusters);
      } catch {
        // Keep the last successful snapshot through transient outages.
      } finally {
        if (!controller.signal.aborted) {
          active = undefined;
          timer = window.setTimeout(sync, delay);
        }
      }
    }

    const events = ["focus", "online", "offline", "pageshow", reconnected];
    events.forEach(event => window.addEventListener(event, sync));
    document.addEventListener("visibilitychange", sync);
    void sync();
    return () => {
      window.clearTimeout(timer);
      active?.abort();
      events.forEach(event => window.removeEventListener(event, sync));
      document.removeEventListener("visibilitychange", sync);
    };
  }, [pathname, signingOut, userId]);

  const [deletionNotice,setDeletionNotice]=useState({message:'',sequence:0});
  function removeCluster(id:string){
    directoryRevision.current++;
    const cluster=drafts.find(item=>item.id===id);
    setDrafts(previous=>previous.filter(item=>item.id!==id));
    setDeletionNotice(previous=>({message:cluster?`${cluster.name} was deleted. Connected provider databases were kept.`:'Cluster deleted. Connected provider databases were kept.',sequence:previous.sequence+1}));
  }
  const paid = ["Pro", "Business Basic", "Business Pro", "Enterprise"].includes(accountPlan);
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

  const [clusterError, setClusterError] = useState('');
  async function addDraft(draft: NewCluster, password: string, blueprint?: string) {
    const error = validateClusterDraft(draft);
    if (error) return error;
    try {
      const response = await dashboardFetch('/api/clusters', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...draft, password, blueprint }) });
      const result = await response.json();
      if (!response.ok) return result.error || 'Could not create cluster.';
      setDrafts(previous => [result.cluster, ...previous]);
      setClusterError('');
      return null;
    } catch { return 'Could not create cluster. Check your connection and try again.'; }
  }

  async function signOut() {
    if (signingOut) return;
    setLogout("pending"); setSignOutError("");
    try {
      const response = await dashboardFetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error("Logout failed");
      setLogout("complete");
    } catch {
      setSignOutError("Could not sign out. Please try again.");
      setLogout("idle");
    }
  }

  return <DashboardContext.Provider value={{ dockTarget, preferences, updatePreferences, preferencesStatus, userId, profile, drafts, addDraft,updateCluster:(id,changes)=>setDrafts(previous=>previous.map(cluster=>cluster.id===id?{...cluster,...changes}:cluster)), removeCluster }}><div className={styles.page} data-dashboard-root data-theme={resolvedTheme} style={appearanceColors(preferences, resolvedTheme === "dark")}>
    <ActionNotice title="Deleted Successfully" message={deletionNotice.message} sequence={deletionNotice.sequence} tone="success"/>
    <header className={styles.header} data-dashboard-header>
      <div className={styles.identity}><ViewTransition name="auth-brand" default="none" share={{ "cluster-entry": "cluster-brand-morph", default: "none" }}><Brand /></ViewTransition><span className={styles.separator}>/</span>{clusterId ? <><WorkspaceSwitcher clusterId={clusterId} /><Link className={workspaceStyles.headerConnect} href={workspacePath(userId, clusterId, "connect") + (search.get("preview") === "connected" ? "&preview=connected" : "")}><ConnectionIcon />Connect database</Link></> : <Link href={clusterPath(userId)} transitionTypes={["cluster-navigation"]} className={styles.pageLabel}>Dashboard</Link>}</div>
      <div className={styles.actions}>
        <nav className={styles.shortcutDock} aria-label="Dashboard shortcuts">
          <DashboardTools setDockTarget={setDockTarget} workspaceId={inWorkspace ? clusterId : null} onDocs={() => open("docs")} />
          <button className={`${styles.iconButton} ${motion.trigger}`} type="button" aria-label="Documentation" onClick={() => open("docs")}><NavigationIcon name="docs" size={17} /><span>Docs</span></button>
        </nav>
        {paid ? <PlanBadge plan={accountPlan} /> : <Link href="/pricing" scroll={false} className={styles.upgrade}>Upgrade</Link>}
        <div ref={account} className={styles.account}>
          <button ref={accountButton} className={styles.accountButton} type="button" aria-label={`Account: ${profile.email}`} aria-expanded={accountOpen} aria-controls={accountOpen ? "dashboard-account-dropdown" : undefined} onClick={() => setAccountOpen(!accountOpen)}>
            <AccountAvatar key={avatarUrls.join("|")} profile={profile} sources={avatarUrls} />
            <b>{profile.firstName}</b><CaretDown size={12} />
          </button>
          {accountOpen && <div id="dashboard-account-dropdown" className={styles.accountMenu}>
            <span>Signed in as</span><strong>{profile.email}</strong>
            <div className={styles.accountLinks}>
              {clusterId && <Link href={`/dashboard/${userId}/account`} className={motion.trigger} onClick={() => setAccountOpen(false)}><NavigationIcon name="account" size={16} /><span>Account</span></Link>}
              {inWorkspace && <button type="button" className={motion.trigger} aria-haspopup="dialog" onClick={() => {
                setAccountOpen(false);
                accountButton.current?.focus({ preventScroll: true });
                window.dispatchEvent(new Event("pollybase:workspace-tour"));
              }}><PlayCircle size={16} /><span>Workspace tour</span></button>}
              <button type="button" className={motion.trigger} onClick={() => setAccountOpen(false)}><NavigationIcon name="previews" size={16} /><span>Feature previews</span></button>
              <button type="button" className={motion.trigger} onClick={() => setAccountOpen(false)}><NavigationIcon name="changelog" size={16} /><span>Changelog</span></button>
            </div>
            <div className={styles.appearance} role="group" aria-label="Appearance">
              <span>Appearance</span>
              {([{ value: "light", label: "Light mode", icon: "light" }, { value: "dark", label: "Dark mode", icon: "dark" }, { value: "system", label: "System", icon: "system" }] as const).map(({ value, label, icon }) => <button key={value} type="button" className={motion.trigger} aria-pressed={preference === value} onClick={() => updatePreferences({theme:value as ThemePreference})}><NavigationIcon name={icon} size={16} /><span>{label}</span><i aria-hidden="true">{preference === value ? "✓" : ""}</i></button>)}
            </div>
            <button type="button" className={`${styles.signOut} ${motion.trigger}`} onClick={() => { setAccountOpen(false); setSignOutError(""); signOutDialog.current?.showModal(); }}><NavigationIcon name="signout" size={16} />Sign out</button>
          </div>}
        </div>
      </div>
    </header>{clusterError && <p role="alert">{clusterError}</p>}{children}
    {signingOut && <SignOutScreen ready={logout === "complete"} />}
    <dialog ref={signOutDialog} className={styles.signOutDialog} aria-labelledby="sign-out-title" onCancel={event => { if (signingOut) event.preventDefault(); }} onClick={event => { if (!signingOut && event.target === event.currentTarget) signOutDialog.current?.close(); }}>
      <header className={styles.signOutHeader}>
        <h2 id="sign-out-title">Sign out</h2>
        <button type="button" aria-label="Close confirmation" disabled={signingOut} onClick={() => signOutDialog.current?.close()}><X size={16} /></button>
      </header>
      <p className={styles.signOutBody}>Are you sure you want to sign out of <strong>{profile.email}</strong>? Any unsaved UI session drafts will be cleared.</p>
      {signOutError && <p className={styles.signOutBody} role="alert">{signOutError}</p>}
      <footer className={styles.signOutFooter}>
        <button type="button" className={styles.signOutCancel} disabled={signingOut} onClick={() => signOutDialog.current?.close()}>Cancel</button>
        <button type="button" className={styles.signOutConfirm} disabled={signingOut} onClick={() => void signOut()}>{signingOut ? "Signing out…" : "Sign out"}</button>
      </footer>
    </dialog>
  </div></DashboardContext.Provider>;
}

