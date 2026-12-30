"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "./workspace-link";
import { useSearchParams } from "next/navigation";
import {Toaster} from "sonner";
import {toast} from "@/lib/notifications/toast";
import runtimeStyles from "./sharding-runtime-panel.module.css";
import { ArrowsClockwise, CaretDown, Columns, Path, ShieldCheck } from "@phosphor-icons/react";
import { type RegisteredDatabase } from "@/lib/clusters/database-overview";
import { compatibleAdapters, mergePolicyDrafts, policyConfigurationStatus, policyDatabaseIDs, type PolicyListEdge, type TopologyGraph } from "@/lib/clusters/topology";
import ResiliencePanel from "./resilience-panel";
import PolicySkeleton from './policy-skeleton';
import ShardingRuntimePanel, { type ShardingRuntimeState } from "./sharding-runtime-panel";
import ReplicationRuntimePanel from "./replication-runtime-panel";
import {replicationPolicyState,type ReplicationSnapshot} from "@/lib/clusters/replication";
import DatabaseProviderIcon from "./database-provider-icon";
import TopologyIcon from "./topology-icon";
import {MigrationBadge,MigrationSpinner,type MigrationSnapshot} from "./migration-progress";
import styles from "./workspace-policies.module.css";

const categories = [
  { id: "sharding", label: "Sharding", Icon: Columns, description: "Define how records will be partitioned between compatible databases." },
  { id: "replication", label: "Replication", Icon: ArrowsClockwise, description: "Connect a source and its destinations in Topology, then return here to replicate tables." },
  { id: "routing", label: "Routing", Icon: Path, description: "Gateway reads automatically use eligible replicas." },
  { id: "resilience", label: "Resilience", Icon: ShieldCheck, description: "Define health checks and intended failover safeguards." },
] as const;

export default function WorkspacePolicies({ clusterId, databases, topologyHref, databasesHref }: { clusterId: string; databases: RegisteredDatabase[] | null; topologyHref: string; databasesHref: string }) {
  const noticeToaster=`policy-connections-${clusterId}`;
  useEffect(()=>()=>{for(const notice of toast.getToasts()){if(String(notice.id).startsWith(`${noticeToaster}-`))toast.dismiss(notice.id);}},[noticeToaster]);
  const [live,setLive]=useState<Record<string,{state:ShardingRuntimeState;progress?:MigrationSnapshot|null}>>({});
  const onRuntime=useCallback((policy:string,state:ShardingRuntimeState,progress?:MigrationSnapshot|null)=>setLive(current=>JSON.stringify(current[policy])===JSON.stringify({state,progress})?current:{...current,[policy]:{state,progress}}),[]);
  const [replication,setReplication]=useState<ReplicationSnapshot|null>(null);
  const [replicationError,setReplicationError]=useState('');
  const refreshReplication=useCallback(async()=>{
    try{const response=await dashboardFetch('/api/clusters/'+clusterId+'/replication',{cache:'no-store',signal:AbortSignal.timeout(20000)});const result=await response.json();if(!response.ok)throw Error(result.error??'Could not load replication status.');setReplication(result);setReplicationError('')}catch(e){setReplicationError((e as Error).message)}
  },[clusterId]);
  const [graph, setGraph] = useState<(Omit<TopologyGraph,"edges"> & {edges: PolicyListEdge[]}) | null>(null);
  const [loadError, setLoadError] = useState("");
  const option = useSearchParams().get("option");
  const selected = Math.max(0, categories.findIndex(category => category.id === option));
  function setSelected(index: number) {
    const url = new URL(window.location.href);
    const next = categories[index].id;
    if (url.searchParams.get("option") === next) return;
    url.searchParams.set("option", next);
    window.history.pushState(null, "", url);
  }
  useEffect(()=>{
    if(selected===0)return;
    const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined,running=false;
    function refresh(){
      if(controller.signal.aborted||running)return;
      if(document.hidden){timer=setTimeout(refresh,60000);return}
      if(timer)clearTimeout(timer);running=true;let delay=60000;
      dashboardFetch('/api/clusters/'+clusterId+'/replication',{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])}).then(async response=>{const result=await response.json();if(!response.ok)throw Error(result.error??'Could not load replication status.');if(!controller.signal.aborted){setReplication(result);setReplicationError('');if(result.jobs.some((job:{state:string})=>['queued','copying','stopping'].includes(job.state)))delay=5000}}).catch(error=>{if(!controller.signal.aborted)setReplicationError(error.message)}).finally(()=>{running=false;if(!controller.signal.aborted)timer=setTimeout(refresh,delay)});
    }
    refresh();window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
    return()=>{controller.abort();if(timer)clearTimeout(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)};
  },[clusterId,selected]);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  const nodes = databases ?? [];
  const compatiblePair = nodes.some(a => nodes.some(b => a.id !== b.id && compatibleAdapters(a.adapter, b.adapter)));
  const ready = graph !== null && databases !== null;
  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await dashboardFetch(`/api/clusters/${clusterId}/topology`, { cache: "no-store", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000) });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "Could not load policies.");
      let drafts: unknown = [];
      try { drafts = JSON.parse(sessionStorage.getItem(`pollybase-topology-drafts:${clusterId}`) ?? '[]'); } catch { /* Saved policies remain available when tab storage is unavailable. */ }
      if (!signal?.aborted) { setGraph(current=>!current||data.revision>=current.revision?{...data,edges:mergePolicyDrafts(data.edges,drafts)}:current); setLoadError(""); }
    } catch (reason) { if (!signal?.aborted) setLoadError((reason as Error).message); }
  }, [clusterId]);
  useEffect(() => {
    const controller=new AbortController();let running=false;
    async function refresh(){if(running||controller.signal.aborted||document.hidden)return;running=true;try{await load(controller.signal);}finally{running=false;}}
    void refresh();const timer=setInterval(()=>void refresh(),30000),resume=()=>void refresh();
    window.addEventListener('focus',resume);document.addEventListener('visibilitychange',resume);window.addEventListener('online',resume);
    return()=>{controller.abort();clearInterval(timer);window.removeEventListener('focus',resume);document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume);};
  }, [load]);

  return <div className={styles.policies}>
    <Toaster id={noticeToaster} position="top-right" className={runtimeStyles.initializationToaster} duration={4500} visibleToasts={1} closeButton swipeDirections={[]} toastOptions={{unstyled:true,classNames:{toast:runtimeStyles.initializationToast,title:runtimeStyles.initializationToastTitle,description:runtimeStyles.initializationToastDescription,closeButton:runtimeStyles.initializationToastClose}}}/>
    <header className={styles.header}>
      <div><h1>Policies</h1><p>Manage database policy connections and table deployments.</p></div>
      <div className={styles.actions}><Link className={styles.edit} href={topologyHref}><TopologyIcon />Edit in Topology</Link></div>
    </header>
    <div className={styles.tabs} role="tablist" aria-label="Policy categories">
      {categories.map((item, index) => <button key={item.id} type="button" role="tab" ref={node => { tabs.current[index] = node; }} id={`${id}-tab-${item.id}`} aria-selected={selected === index} aria-controls={`${id}-panel-${item.id}`} tabIndex={selected === index ? 0 : -1}
        onClick={() => setSelected(index)} onKeyDown={event => {
          let next = index;
          if (event.key === "ArrowRight") next = (index + 1) % categories.length;
          else if (event.key === "ArrowLeft") next = (index + categories.length - 1) % categories.length;
          else if (event.key === "Home") next = 0;
          else if (event.key === "End") next = categories.length - 1;
          else return;
          event.preventDefault(); setSelected(next); tabs.current[next]?.focus();
        }}>{item.label}{graph && <span className={styles.count}>{graph.edges.filter(edge => edge.type === item.id).length}</span>}</button>)}
    </div>
    {loadError && <div className={styles.error} role="alert">{loadError} <button onClick={() => void load()}>Reload policies</button></div>}
    {!ready ? !loadError && <PolicySkeleton/> : categories.map(({ id: categoryId, Icon, label, description }, index) => {
      const policies = graph.edges.filter(edge => edge.type === categoryId);
      return <section key={categoryId} role="tabpanel" id={`${id}-panel-${categoryId}`} aria-labelledby={`${id}-tab-${categoryId}`} tabIndex={0} hidden={selected !== index} className={policies.length || (categoryId==='routing'||categoryId==='resilience') ? styles.list : styles.panel}>
        {categoryId==='resilience'&&<ResiliencePanel clusterId={clusterId} snapshot={replication} error={replicationError} refresh={refreshReplication} openReplication={()=>setSelected(1)}/>}
        {categoryId==='routing'&&<article className={styles.draft}>
          <h2>Automatic read routing</h2>
          <p>Send a SELECT query to the source database through the gateway. Pollybase chooses a replica for that table using response time, current load and replication lag. Joins and strong reads stay on the source.</p>
          {replicationError?<p role="alert">{replicationError}</p>:!replication?<p>Checking replication…</p>:<>
            <dl className={styles.settings}>
              <div><dt>Streaming tables</dt><dd>{replication.jobs.filter(job=>job.desired==="active"&&["streaming","awaiting-config"].includes(job.state)).length}</dd></div>
              <div><dt>Maximum WAL backlog</dt><dd>1 MiB</dd></div>
              <div><dt>Fallback</dt><dd>Source database</dd></div>
            </dl>
            {!replication.jobs.some(job=>job.desired==="active"&&["streaming","awaiting-config"].includes(job.state))&&<p>Reads currently use the source. To distribute reads, create a replication policy in Topology and start a table under Replication.</p>}
          </>}
          <p>For the latest committed data, send <code>{"\"consistency\": \"strong\""}</code> with the source database ID. Replica reads may lag behind writes.</p>
          <Link href={topologyHref}>Customize routing in Topology</Link>
        </article>}
        {policies.length ? policies.map(edge => <details key={edge.id} className={styles.draft}>
          <summary className={styles.draftHeader}><span className={styles.icon} data-busy={['importing','rebalancing'].includes(live[edge.id]?.state??'')}><span className={styles.iconGlyph}><Icon size={20}/></span><span className={styles.iconSpinner}><MigrationSpinner size={20}/></span></span><span className={styles.policyTitle}><span>{edge.name}</span>{<span className={styles.badge}>{edge.draft?policyConfigurationStatus(edge,!edge.localOnly,nodes).label:edge.type==="replication"?(replication?replicationPolicyState(replication.jobs,edge.id):"Loading replication…"):edge.type==="routing"&&!edge.draft?(policies.filter(p=>!p.draft&&p.source===edge.source).length>1?"Conflicting overrides · Source only":"Routing override"):edge.type!=="sharding"?"Saved · Not deployed":live[edge.id]===undefined?"Checking runtime…" :live[edge.id].progress&&['importing','rebalancing'].includes(live[edge.id].state)?<MigrationBadge progress={live[edge.id].progress!}/>:({none:"Saved · No sharded tables",importing:"Preparing table…","needs-review":"Needs attention",rebalancing:"Live · Rebalancing",ready:"Legacy document collection","table-ready":"Active · Table sharding"})[live[edge.id].state]}</span>}</span><CaretDown aria-hidden="true" size={16} className={styles.caret}/></summary>
          {edge.draft && <p role="status">{policyConfigurationStatus(edge,!edge.localOnly,nodes).detail} <Link href={topologyHref}>View configuration in Topology</Link></p>}
          <div className={styles.endpoints}>{policyDatabaseIDs(edge).map((nodeId, i) => { const node = nodes.find(item => item.id === nodeId); return <div key={nodeId}>{edge.type!=="sharding"&&i === 1 && <span aria-hidden="true">→</span>}<DatabaseProviderIcon adapter={node?.adapter ?? ""} size={18} /><strong>{node?.name ?? "Disconnected database"}</strong><small>{edge.type==="sharding"?"Member":i === 0 ? "Source" : "Target"}</small></div>; })}</div>
          {edge.description && <p>{edge.description}</p>}{edge.type==="sharding"&&[edge.source,edge.target,...edge.targets??[]].some(id=>nodes.some(node=>node.id===id&&node.adapter==="pollybase"&&node.pollydbIsolation!=="ready"))&&<p>Waiting for isolated PollyDB storage. Finish provisioning or migrate the legacy partition before activating this policy.</p>}
          <dl className={styles.settings}>{Object.entries(edge.settings ?? {}).map(([key, value]) => <div key={key}><dt>{{ strategy: "Strategy", key: "Existing routing field", keyMode: "Routing", shards: "Planned databases", mode: "Mode", intervalSeconds: "Check interval (seconds)", failureThreshold: "Failure threshold", readWeight: "Read weight (%)" }[key] ?? key}</dt><dd>{key==="keyMode"&&value==="auto"?"Pollybase-managed":String(value)}</dd></div>)}</dl>
          {edge.type==="replication"&&!edge.draft&&<ReplicationRuntimePanel clusterId={clusterId} policy={edge} databases={nodes} snapshot={replication} error={replicationError} onRefresh={refreshReplication}/>}
          {edge.type==="sharding"&&!edge.draft&&<ShardingRuntimePanel clusterId={clusterId} policyId={edge.id} policyName={edge.name} policyNodes={[...new Set([edge.source,edge.target,...edge.targets??[]])]} strategy={edge.settings?.strategy??"hash"} keyMode={edge.settings?.keyMode} policyKey={edge.settings?.key} databases={nodes} onStatus={onRuntime}/>}
        </details>) : (categoryId==="routing"||categoryId==="resilience")?null:<><span className={styles.icon}><Icon size={20} /></span><div><h2>No {label.toLowerCase()} policies yet</h2><p>{description}</p></div>{(categoryId==='replication'?nodes.filter(node=>node.adapter!=='mongo'&&(node.adapter!=='pollybase'||node.pollydbIsolation==='ready')).length>=2:compatiblePair) ? <Link className={styles.primary} href={topologyHref}>Create in Topology</Link> : <><p>Connect two compatible database instances to create a policy.</p><Link className={styles.primary} href={databasesHref}>Connect database</Link></>}</>}
      </section>;
    })}


  </div>;
}
