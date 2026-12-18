"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChartBar, Circle, Database, List, X } from "@phosphor-icons/react";
import { workspacePath } from "@/lib/dashboard/cluster-config";
import { useDashboard } from "./dashboard-shell";
import { workspaceNavigation } from "./workspace-navigation";
import styles from "./cluster-workspace.module.css";
import motion from "./navigation-motion.module.css";
import NavigationIcon from "./navigation-icon";
import ConnectedOverview from "./connected-overview";
import ConnectionIcon from "./connection-icon";
import TopologyIcon from "./topology-icon";
import WorkspaceDatabases from "./workspace-databases";
import ConnectDatabasePage from "./connect-database-page";
import WorkspaceTopology from "./workspace-topology";
import WorkspacePolicies from "./workspace-policies";
import WorkspaceSettings from "./workspace-settings";
import { WorkspaceAutomation, WorkspaceData, WorkspaceLogs, WorkspaceMonitoring, WorkspaceOperations } from "./workspace-tools";

const checklist = [
  ["Connect a database", "Register your first hosted database instance.", "connect"],
  ["Connect additional instances", "Required for replication or cross-database sharding.", "connect"],
  ["Configure orchestration policy", "Define routing, replication, or sharding in Topology.", "topology"],
  ["Verify connectivity & telemetry", "Confirm health checks and query metrics are reporting.", "monitoring"],
] as const;

export default function ClusterWorkspace({ userId, clusterId }: { userId: string; clusterId: string }) {
  const query = useSearchParams();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const requested = query.get("") ?? query.get("view") ?? "home";
  const current = workspaceNavigation.find(item => item.id === (requested === "connect" ? "databases" : requested)) ?? workspaceNavigation[0];
  const { drafts } = useDashboard();
  const cluster = drafts.find(item => item.name === clusterId);
  const name = cluster?.name ?? clusterId;
  // Explicit design preview until a real connection service is introduced.
  const connected = query.get("preview") === "connected";
  const href = (view: string) => workspacePath(userId, clusterId, view) + (connected ? "&preview=connected" : "");

  return <div className={styles.shell}>
    <button className={styles.mobileToggle} type="button" aria-expanded={navigationOpen} aria-controls="cluster-navigation" onClick={() => setNavigationOpen(!navigationOpen)}>{navigationOpen ? <X size={18} /> : <List size={18} />}<span>{current.label}</span></button>
    <aside className={`${styles.sidebar} ${navigationOpen ? styles.sidebarOpen : ""} ${sidebarExpanded ? styles.sidebarExpanded : ""}`} id="cluster-navigation" aria-label="Cluster navigation"
      onPointerEnter={event => { if (event.pointerType === "mouse") setSidebarExpanded(true); }}
      onPointerLeave={event => { if (event.pointerType === "mouse") setSidebarExpanded(false); }}
      onFocus={event => { if (event.target.matches(":focus-visible")) setSidebarExpanded(true); }}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setSidebarExpanded(false); }}
      onKeyDown={event => { if (event.key === "Escape") setSidebarExpanded(false); }}>
      <nav>{workspaceNavigation.map((item, index) => {
        const groupStart = item.group && item.group !== workspaceNavigation[index - 1]?.group;
        return <div key={item.id} className={item.id === "settings" ? styles.settingsNav : undefined}>
          {groupStart && item.id !== "settings" && <span className={styles.group}>{item.group}</span>}
          <Link className={motion.trigger} data-icon-motion={item.id} href={href(item.id)} aria-label={item.label} title={item.label} aria-current={current.id === item.id ? "page" : undefined} onClick={() => setNavigationOpen(false)}><NavigationIcon name={item.id} /><span>{item.label}</span></Link>
        </div>;
      })}</nav>
    </aside>
    <main className={`${styles.main} ${(current.id === "topology" || current.id === "settings") ? styles.topologyMain : ""}`}>
      <div className={styles.content}>
        {requested === "connect" ? <ConnectDatabasePage key={clusterId} name={name} databasesHref={href("databases")} /> : current.id === "home" ? connected ? <ConnectedOverview name={name} topologyHref={href("topology")} databasesHref={href("databases")} /> : <>
          <section className={styles.overviewHeader}>
            <div><div className={styles.headingRow}><h1>{name}</h1><span className={styles.status}><i />No databases connected</span></div><p>Cluster orchestration boundary · 0 connected databases · 0 active policies</p></div>
            <div className={styles.actions}><Link href={href("topology")}><TopologyIcon />Open topology</Link><Link className={styles.primary} href={href("connect")}><ConnectionIcon />Connect database</Link></div>
          </section>
          <section className={styles.onboarding}>
            <span className={styles.emptyIcon}><Database size={24} /></span>
            <div><h2>Connect your first database</h2><p>Connect an independently hosted PostgreSQL, Neon, Supabase, or MongoDB instance to configure topology, orchestration policies, and real-time telemetry.</p></div>
            <Link className={styles.primary} href={href("connect")}><ConnectionIcon />Connect database</Link>
          </section>
          <section className={styles.panels}>
            <div className={styles.panel}><div className={styles.panelHeader}><h2>Cluster setup</h2><span>0 / 4 complete</span></div><div className={styles.checklist}>{checklist.map(([title, description, view], index) => <Link key={title} className={index === 0 ? styles.firstStep : undefined} href={href(view)}><Circle size={18} /><div><strong>{title}</strong><p>{description}</p></div></Link>)}</div></div>
            <div className={styles.panel}><div className={styles.panelHeader}><h2>Cluster telemetry</h2><span>No observations</span></div><div className={styles.telemetry}><span className={styles.emptyIcon}><ChartBar size={20} weight="fill" /></span><h3>No telemetry recorded yet</h3><p>Bar charts for queries by database, storage capacity, and latency trends will appear here once at least one database is connected and reporting.</p></div></div>
          </section>
        </> : current.id === "databases" ? <WorkspaceDatabases connected={connected} connectHref={href("connect")} /> : current.id === "topology" ? <WorkspaceTopology connected={connected} databasesHref={href("connect")} policiesHref={href("policies")} /> : current.id === "policies" ? <WorkspacePolicies topologyHref={href("topology")} databasesHref={href("connect")} /> : current.id === "automation" ? <WorkspaceAutomation databasesHref={href("connect")} /> : current.id === "data" ? <WorkspaceData databasesHref={href("connect")} /> : current.id === "operations" ? <WorkspaceOperations databasesHref={href("connect")} /> : current.id === "monitoring" ? <WorkspaceMonitoring databasesHref={href("connect")} /> : current.id === "events" ? <WorkspaceLogs /> : <WorkspaceSettings key={clusterId} name={name} clusterId={clusterId} />}
      </div>
    </main>
  </div>;
}









