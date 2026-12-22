"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import {Toaster,toast} from "sonner";
import runtimeStyles from "./sharding-runtime-panel.module.css";
import { ArrowsClockwise, CaretDown, Columns, Path, ShieldCheck } from "@phosphor-icons/react";
import { type RegisteredDatabase } from "@/lib/clusters/database-overview";
import { compatibleAdapters, type TopologyGraph } from "@/lib/clusters/topology";
import PolicySkeleton from './policy-skeleton';
import ShardingRuntimePanel, { type ShardingRuntimeState } from "./sharding-runtime-panel";
import DatabaseProviderIcon from "./database-provider-icon";
import TopologyIcon from "./topology-icon";
import {MigrationSpinner,type MigrationSnapshot} from "./migration-progress";
import styles from "./workspace-policies.module.css";

const categories = [
  { id: "sharding", label: "Sharding", Icon: Columns, description: "Define how records will be partitioned between compatible databases." },
  { id: "replication", label: "Replication", Icon: ArrowsClockwise, description: "Define a source, destination, and intended replication mode." },
  { id: "routing", label: "Routing", Icon: Path, description: "Define the intended query routing and read distribution strategy." },
  { id: "resilience", label: "Resilience", Icon: ShieldCheck, description: "Define health checks and intended failover safeguards." },
] as const;

export default function WorkspacePolicies({ clusterId, databases, topologyHref, databasesHref }: { clusterId: string; databases: RegisteredDatabase[] | null; topologyHref: string; databasesHref: string }) {
  const noticeToaster=`policy-connections-${clusterId}`;
  useEffect(()=>()=>{for(const notice of toast.getToasts()){if(String(notice.id).startsWith(`${noticeToaster}-`))toast.dismiss(notice.id);}},[noticeToaster]);
  const [live,setLive]=useState<Record<string,{state:ShardingRuntimeState;progress?:MigrationSnapshot|null}>>({});
  const onRuntime=useCallback((policy:string,state:ShardingRuntimeState,progress?:MigrationSnapshot|null)=>setLive(current=>JSON.stringify(current[policy])===JSON.stringify({state,progress})?current:{...current,[policy]:{state,progress}}),[]);
  const [graph, setGraph] = useState<TopologyGraph | null>(null);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  const nodes = databases ?? [];
  const compatiblePair = nodes.some(a => nodes.some(b => a.id !== b.id && compatibleAdapters(a.adapter, b.adapter)));
  const ready = graph !== null && databases !== null;
  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch(`/api/clusters/${clusterId}/topology`, { cache: "no-store", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000) });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "Could not load policies.");
      if (!signal?.aborted) { setGraph(current=>!current||data.revision>=current.revision?{...data,edges:data.edges.filter((edge:{draft?:boolean})=>!edge.draft)}:current); setLoadError(""); }
    } catch (reason) { if (!signal?.aborted) setLoadError((reason as Error).message); }
  }, [clusterId]);
  useEffect(() => {
    const controller=new AbortController();let running=false;
    async function refresh(){if(running||controller.signal.aborted||document.hidden)return;running=true;try{await load(controller.signal);}finally{running=false;}}
    void refresh();const timer=setInterval(()=>void refresh(),5000),resume=()=>void refresh();
    window.addEventListener('focus',resume);document.addEventListener('visibilitychange',resume);window.addEventListener('online',resume);
    return()=>{controller.abort();clearInterval(timer);window.removeEventListener('focus',resume);document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume);};
  }, [load]);

  return <div className={styles.policies}>
    <Toaster id={noticeToaster} position="top-right" className={runtimeStyles.initializationToaster} duration={4500} visibleToasts={1} closeButton swipeDirections={[]} toastOptions={{unstyled:true,classNames:{toast:runtimeStyles.initializationToast,title:runtimeStyles.initializationToastTitle,description:runtimeStyles.initializationToastDescription,closeButton:runtimeStyles.initializationToastClose}}}/>
    <header className={styles.header}>
      <div><h1>Policies</h1><p>View policies created in Topology and manage table sharding. Other policy types remain configuration only.</p></div>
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
      return <section key={categoryId} role="tabpanel" id={`${id}-panel-${categoryId}`} aria-labelledby={`${id}-tab-${categoryId}`} tabIndex={0} hidden={selected !== index} className={policies.length ? styles.list : styles.panel}>
        {policies.length ? policies.map(edge => <details key={edge.id} className={styles.draft}>
          <summary className={styles.draftHeader}><span className={styles.icon} data-busy={['importing','rebalancing'].includes(live[edge.id]?.state??'')}><span className={styles.iconGlyph}><Icon size={20}/></span><span className={styles.iconSpinner}><MigrationSpinner size={20}/></span></span><span className={styles.policyTitle}><span>{edge.name}</span>{<span className={styles.badge}>{edge.draft||edge.type!=="sharding"?"Draft · Not deployed":live[edge.id]===undefined?"Checking runtime…":({none:"Draft · Not deployed",importing:"Preparing table…","needs-review":"Needs attention",rebalancing:"Live · Rebalancing",ready:"Legacy document collection","table-ready":"Active · Table sharding"})[live[edge.id].state]}</span>}</span><CaretDown aria-hidden="true" size={16} className={styles.caret}/></summary>
          <div className={styles.endpoints}>{[...new Set([edge.source, edge.target,...edge.targets??[]])].map((nodeId, i) => { const node = nodes.find(item => item.id === nodeId); return <div key={nodeId}>{edge.type!=="sharding"&&i === 1 && <span aria-hidden="true">→</span>}<DatabaseProviderIcon adapter={node?.adapter ?? ""} size={18} /><strong>{node?.name ?? "Disconnected database"}</strong><small>{edge.type==="sharding"?"Member":i === 0 ? "Source" : "Target"}</small></div>; })}</div>
          {edge.description && <p>{edge.description}</p>}
          <dl className={styles.settings}>{Object.entries(edge.settings ?? {}).map(([key, value]) => <div key={key}><dt>{{ strategy: "Strategy", key: "Shard key", shards: "Planned databases", mode: "Mode", intervalSeconds: "Check interval (seconds)", failureThreshold: "Failure threshold", readWeight: "Read weight (%)" }[key] ?? key}</dt><dd>{String(value)}</dd></div>)}</dl>
          {edge.type==="sharding"&&!edge.draft&&<ShardingRuntimePanel clusterId={clusterId} policyId={edge.id} policyName={edge.name} policyNodes={[...new Set([edge.source,edge.target,...edge.targets??[]])]} strategy={edge.settings?.strategy??"hash"} databases={nodes} onStatus={onRuntime}/>}
        </details>) : <><span className={styles.icon}><Icon size={20} /></span><div><h2>No {label.toLowerCase()} policies yet</h2><p>{description}</p></div>{compatiblePair ? <Link className={styles.primary} href={topologyHref}>Create in Topology</Link> : <><p>Connect two compatible database instances to create a policy.</p><Link className={styles.primary} href={databasesHref}>Connect database</Link></>}</>}
      </section>;
    })}


  </div>;
}
