"use client";
import { dashboardFetch, reconnected } from "@/lib/dashboard/dashboard-fetch";

import WorkspaceTour from "./workspace-tour";
import { useCallback,useEffect,useMemo,useState } from "react";
import Link from "./workspace-link";
import { useSearchParams } from "next/navigation";
import { ChartBar, CheckCircle, Circle, Database, List, X } from "@phosphor-icons/react";
import { databaseSetupProgress, type RegisteredDatabase } from "@/lib/clusters/database-overview";
import { workspacePath,resolveCluster } from "@/lib/dashboard/cluster-config";
import { useDashboard } from "./dashboard-shell";
import { workspaceNavigation } from "./workspace-navigation";
import styles from "./cluster-workspace.module.css";
import motion from "./navigation-motion.module.css";
import NavigationIcon from "./navigation-icon";
import ConnectedOverview from "./connected-overview";
import DatabaseConnectedOverview from "./database-connected-overview";
import ClusterOverviewSkeleton from "./cluster-overview-skeleton";
import RegisteredDatabaseOverview from "./registered-database-overview";
import ConnectionIcon from "./connection-icon";
import TopologyIcon from "./topology-icon";
import WorkspaceDatabases from "./workspace-databases";
import ConnectDatabasePage from "./connect-database-page";
import WorkspaceTopology from "./workspace-topology";
import WorkspacePolicies from "./workspace-policies";
import WorkspaceSettings from "./workspace-settings";
import WorkspaceAutomation from "./workspace-automation";
import WorkspaceCron from "./workspace-cron";
import { WorkspaceData, WorkspaceLogs, WorkspaceMonitoring, WorkspaceOperations } from "./workspace-tools";

const checklist = [
  ["Connect a database", "Register your first hosted database instance.", "connect"],
  ["Connect additional instances", "Required for replication or cross-database sharding.", "connect"],
  ["Configure orchestration policy", "Define routing, replication, or sharding in Topology.", "topology"],
  ["Verify database connectivity", "Confirm each saved database passes a connection test.", "databases"],
] as const;

export default function ClusterWorkspace({ userId, clusterId,clusterUUID }: { userId: string; clusterId: string;clusterUUID?:string }) {
  const query = useSearchParams();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const requested = query.get("") ?? query.get("view") ?? "home";
  const current = workspaceNavigation.find(item => item.id === (requested === "connect" ? "databases" : requested)) ?? workspaceNavigation[0];
  const { drafts, preferences } = useDashboard();
  const cluster = resolveCluster(drafts,clusterUUID??clusterId);
  const name = cluster?.name ?? clusterId;
  const persistentId=clusterUUID??cluster?.id??clusterId;
  // Connect and Databases own their inventory. A return to Overview must
  // discard the pre-edit snapshot even when Next preserves this component.
  const section=current.id==="databases"?"manager":current.id==="home"?"overview":"workspace";
  const inventory=useMemo(()=>({clusterId:persistentId,section}),[persistentId,section]);
  const [snapshot,setSnapshot]=useState<{inventory:typeof inventory;databases:RegisteredDatabase[]}|null>(null);
  const [loadError,setLoadError]=useState<{inventory:typeof inventory;message:string}|null>(null);
  const [refresh,setRefresh]=useState(0);
  const refreshOverview=useCallback(()=>setRefresh(value=>value+1),[]);
  useEffect(()=>{
    if(inventory.section==="manager")return;
    let active:AbortController|undefined;
    async function load(){
      active?.abort();
      const controller=new AbortController();
      active=controller;
      try{
        const response=await dashboardFetch(`/api/clusters/${inventory.clusterId}/databases`,{cache:'no-store',signal:controller.signal});
        if(!response.ok)throw Error('Could not load saved database connections.');
        const data=await response.json();
        if(!Array.isArray(data.databases))throw Error('Could not load saved database connections.');
        if(!controller.signal.aborted){setSnapshot({inventory,databases:data.databases});setLoadError(null);}
      }catch(error){if(!controller.signal.aborted)setLoadError({inventory,message:(error as Error).message});}
    }
    void load();
    const onFocus=()=>void load();window.addEventListener('focus',onFocus);window.addEventListener(reconnected,onFocus);
    return()=>{active?.abort();window.removeEventListener('focus',onFocus);window.removeEventListener(reconnected,onFocus);};
  },[inventory,refresh]);
  const databases=snapshot?.inventory===inventory?snapshot.databases:null;
  const registeredCount=databases?.length??null;
  const error=loadError?.inventory===inventory?loadError.message:'';
  const progress=databaseSetupProgress(databases??[]);
  // Sample metrics are available only through the explicit design-preview query.
  const connected = query.get("preview") === "connected";
  const href = (view: string, option = "sharding") => workspacePath(userId, clusterId, view)
    + (view === "policies" ? "&option=" + encodeURIComponent(option) : "")
    + (connected ? "&preview=connected" : "");

  return <div className={styles.shell}>
    <button className={styles.mobileToggle} type="button" aria-expanded={navigationOpen} aria-controls="cluster-navigation" onClick={() => setNavigationOpen(!navigationOpen)}>{navigationOpen ? <X size={18} /> : <List size={18} />}<span>{current.label}</span></button>
    <aside className={`${styles.sidebar} ${navigationOpen ? styles.sidebarOpen : ""} ${(preferences.sidebar === "Open" || (preferences.sidebar === "Expand on hover" && sidebarExpanded)) ? styles.sidebarExpanded : ""}`} id="cluster-navigation" aria-label="Cluster navigation" data-sidebar-behavior={preferences.sidebar}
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
        {requested === "connect" ? <ConnectDatabasePage key={clusterId} clusterId={persistentId} name={name} databasesHref={href("databases")} /> : current.id === "home" ? connected ? <ConnectedOverview name={name} topologyHref={href("topology")} databasesHref={href("databases")} /> : databases===null ? error?<section className={styles.panel} role="alert">{error} <button type="button" onClick={refreshOverview}>Retry</button></section>:<ClusterOverviewSkeleton/> : databases.length ? <DatabaseConnectedOverview topologyHref={href("topology")} name={name} databases={databases} clusterId={persistentId} onRefresh={refreshOverview} databasesHref={href('databases')} keysHref={`${href("settings")}&option=keys`} policiesHref={href("policies", "routing")} /> : <>
          <section className={styles.overviewHeader}>
            <div><div className={styles.headingRow}><h1>{name}</h1><span className={styles.status}><i />{registeredCount===null?(error?"Connections unavailable":"Loading connections…"):registeredCount?`${registeredCount} ${registeredCount===1?'database':'databases'} registered`:"No databases connected"}</span></div><p>Cluster orchestration boundary{registeredCount!==null?` · ${registeredCount} registered ${registeredCount===1?'database':'databases'}`:''}</p></div>
            <div className={styles.actions}><Link href={href("topology")}><TopologyIcon />Open topology</Link><Link className={styles.primary} href={href("connect")}><ConnectionIcon />Connect database</Link></div>
          </section>
          {error&&<div role="alert" className={styles.loadError}>{error} <button type="button" onClick={()=>setRefresh(value=>value+1)}>Retry</button></div>}
          {databases===null?<section className={styles.panel} role="status">{error?'Saved connections are unavailable. Retry to load them.':'Loading saved database connections…'}</section>:databases.length?<RegisteredDatabaseOverview databases={databases} manageHref={href('databases')} />:<section className={styles.onboarding}>
            <span className={styles.emptyIcon}><Database size={24} /></span>
            <div><h2>Connect your first database</h2><p>Connect an independently hosted PostgreSQL, Neon, Supabase, or MongoDB instance to get started.</p></div>
            <Link className={styles.primary} href={href("connect")}><ConnectionIcon />Connect database</Link>
          </section>}
          <section className={styles.panels}>
            <div className={styles.panel}><div className={styles.panelHeader}><h2>Cluster setup</h2><span>{databases===null?'Loading…':`${progress.complete} / 4 complete`}</span></div><div className={styles.checklist}>{checklist.map(([title, description, view], index) => <Link key={title} className={progress.steps[index]?styles.completedStep:index === 0 ? styles.firstStep : undefined} href={href(progress.steps[index]&&index<2?'databases':view)}>{progress.steps[index]?<CheckCircle size={18} weight="fill" aria-label="Complete" />:<Circle size={18} aria-label="Pending" />}<div><strong>{title}</strong><p>{progress.steps[index]?(index===0?'Your first database is registered.':index===1?`${registeredCount} database instances are registered.`:'All saved databases passed their latest connection test.'):description}</p></div></Link>)}</div></div>
            <div className={styles.panel}><div className={styles.panelHeader}><h2>Cluster telemetry</h2><span>{databases===null?'Loading…':`${progress.verified} verified ${progress.verified===1?'connection':'connections'}`}</span></div>{databases?.length?<div className={styles.verifications}><h3>Latest connection checks</h3>{databases.map(database=><div key={database.id}><strong>{database.name}</strong><span className={database.status==='connected'?styles.verified:styles.unreachable}>{database.status==='connected'?`${database.latencyMs} ms · TLS verified`:'Last test failed'}</span></div>)}<p>These are saved connection-test results. Continuous query, CPU, and storage telemetry is not collected yet.</p></div>:<div className={styles.telemetry}><span className={styles.emptyIcon}><ChartBar size={20} weight="fill" /></span><h3>{databases===null?'Loading connection checks…':'No connection checks yet'}</h3><p>Verified connection results appear here after you save a database.</p></div>}</div>
          </section>
        </> : current.id === "databases" ? <WorkspaceDatabases clusterId={persistentId} connected={connected} connectHref={href("connect")} /> : current.id === "topology" ? <WorkspaceTopology key={persistentId} clusterId={persistentId} databases={databases} databasesHref={href("connect")} policiesHref={href("policies")} /> : current.id === "policies" ? <WorkspacePolicies key={persistentId} clusterId={persistentId} databases={databases} topologyHref={href("topology")} databasesHref={href("connect")} /> : current.id === "cron" ? <WorkspaceCron clusterId={persistentId} databases={databases} /> : current.id === "automation" ? <WorkspaceAutomation clusterId={persistentId} databases={databases} databasesHref={href("connect")} topologyHref={href("topology")} /> : current.id === "data" ? <WorkspaceData key={persistentId} clusterId={persistentId} databases={databases} databasesHref={href("connect")} /> : current.id === "operations" ? <WorkspaceOperations key={persistentId} clusterId={persistentId} databases={databases} databasesHref={href("connect")} policiesHref={href("policies")} /> : current.id === "monitoring" ? <WorkspaceMonitoring clusterId={persistentId} databasesHref={href("connect")} /> : current.id === "events" ? <WorkspaceLogs key={persistentId} clusterId={persistentId} /> : <WorkspaceSettings key={clusterUUID??cluster?.id??clusterId} name={name} clusterId={clusterUUID??cluster?.id??clusterId} />}
      </div>
    </main>
    <WorkspaceTour autoOffer={current.id === "home" && !connected && databases !== null} />
  </div>;
}









