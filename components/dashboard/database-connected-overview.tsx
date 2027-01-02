"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";

import { useEffect, useId, useRef, useState } from "react";
import { ArrowsLeftRight, CaretRight, CheckCircle, WarningCircle, Clock, Cpu, TreeStructure } from "@phosphor-icons/react";
import { clusterStorageView } from "@/lib/clusters/infrastructure-storage";
import { formatDatabaseBytes, type RegisteredDatabase } from "@/lib/clusters/database-overview";
import type { TopologyGraph } from '@/lib/clusters/topology';
import DatabaseOverviewCanvas from "./database-overview-canvas";
import ClusterApiConnection from "./cluster-api-connection";
import DatabaseAnalytics from "./database-analytics";
import styles from "./database-analytics.module.css";


function DatabaseHealth({databases}: {databases: RegisteredDatabase[]}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open,setOpen] = useState(false);
  const healthy = databases.every(db => db.status === "connected");

  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      const menu = panel.current;
      if (menu?.matches(":popover-open") && !(event.target instanceof Node && menu.contains(event.target))) menu.hidePopover();
    }
    window.addEventListener("resize",dismiss);
    document.addEventListener("scroll",dismiss,true);
    return () => {
      window.removeEventListener("resize",dismiss);
      document.removeEventListener("scroll",dismiss,true);
    };
  },[open]);

  return <>
    <button ref={trigger} type="button" className={styles.health} data-healthy={healthy}
      popoverTarget={id} aria-expanded={open} aria-controls={id}>
      <span className={styles.dots} aria-hidden="true">{Array.from({length:6},(_,i)=><i key={i}/>)}</span>
      <span><small>Status</small>{healthy ? "Healthy" : "Needs attention"}</span>
    </button>
    <div id={id} ref={panel} popover="auto" role="region" aria-label="Database health" className={styles.healthPanel}
      onToggle={event=>setOpen(event.currentTarget.matches(":popover-open"))}
      onBeforeToggle={event=>{
        if (event.newState !== "open" || !trigger.current) return;
        const rect = trigger.current.getBoundingClientRect();
        const style = event.currentTarget.style;
        const below = innerHeight - rect.bottom - 16;
        const above = rect.top - 16;
        const down = below >= Math.min(320,databases.length*56) || below >= above;
        style.left = Math.max(10, Math.min(rect.left,innerWidth-270))+"px";
        style.top = down ? rect.bottom+6+"px" : "auto";
        style.bottom = down ? "auto" : innerHeight-rect.top+6+"px";
        style.maxHeight = Math.min(320,down ? below : above)+"px";
        style.transformOrigin = down ? "top left" : "bottom left";
      }}>
      {databases.map(db=>{
        const ok = db.status === "connected";
        const Icon = ok ? CheckCircle : WarningCircle;
        return <div key={db.id} data-ok={ok}>
          <Icon size={18} aria-hidden="true"/>
          <div>{db.name}<small>{ok ? "Healthy" : "Not verified"}
            {Number.isFinite(Date.parse(db.verifiedAt)) && " · "+new Date(db.verifiedAt).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}
          </small></div>
        </div>;
      })}
    </div>
  </>;
}

export default function DatabaseConnectedOverview({ name, databases, databasesHref, topologyHref, keysHref, policiesHref, clusterId, onRefresh }: { name: string; databases: RegisteredDatabase[]; databasesHref: string; topologyHref:string; keysHref: string; policiesHref: string; clusterId:string; onRefresh:()=>void }) {
  const [compute,setCompute]=useState<{clusterId:string;name:string|null;allocated?:number}|null>(null);
  useEffect(()=>{
    const controller=new AbortController();let running=false;
    async function update(){
      if(running||controller.signal.aborted||document.hidden||!navigator.onLine)return;
      running=true;
      try{
        const response=await dashboardFetch(`/api/clusters/${clusterId}/settings`,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});
        if(!response.ok)throw Error('Compute unavailable');
        const {infrastructure}=await response.json();
        const name=infrastructure?.computeReady===true&&typeof infrastructure.compute?.name==='string'?infrastructure.compute.name:null;
        const {localAllocated}=clusterStorageView(infrastructure,clusterId);
        if(!controller.signal.aborted)setCompute({clusterId,name,allocated:localAllocated});
      }catch{if(!controller.signal.aborted)setCompute(previous=>previous?.clusterId===clusterId?previous:{clusterId,name:null});}
      finally{running=false;}
    }
    void update();const timer=setInterval(()=>void update(),30000);
    const resume=()=>void update();document.addEventListener('visibilitychange',resume);window.addEventListener('online',resume);window.addEventListener('focus',resume);
    return()=>{controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume);window.removeEventListener('focus',resume);};
  },[clusterId]);
  const [orchestration,setOrchestration]=useState<{topology:string;migration:string;graph:TopologyGraph}|null>(null);
  const [orchestrationError,setOrchestrationError]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();let running=false;
    async function update(){
      if(running||controller.signal.aborted||document.hidden||!navigator.onLine)return;
      running=true;
      try{
        const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(20000)]);
        async function read(path:string){const response=await dashboardFetch(`/api/clusters/${clusterId}/${path}`,{cache:'no-store',signal});if(!response.ok)throw Error('Status unavailable');return response.json();}
        const [graph,runtimes]=await Promise.all([read('topology'),read('sharding')]);
        const collections=runtimes.collections as {id:string}[];
        type Migration={schema:string;table:string;state:string;snapshotAt?:string;updatedAt?:string;createdAt?:string};
        const imports:(Migration|null)[]=[];
        for(let index=0;index<collections.length;index+=3){
          imports.push(...await Promise.all(collections.slice(index,index+3).map(async collection=>(await read(`sharding/${collection.id}/import`)).import as Migration|null)));
        }
        const migrations=imports.filter((item):item is Migration=>item!==null).sort((a,b)=>(Date.parse(b.updatedAt??b.snapshotAt??b.createdAt??'')||0)-(Date.parse(a.updatedAt??a.snapshotAt??a.createdAt??'')||0));
        const types=[...new Set((graph.edges as {type:string}[]).map(edge=>edge.type))];
        const topology=types.length?types.map(type=>type.charAt(0).toUpperCase()+type.slice(1)).join(' · '):'Not configured';
        const last=migrations[0];
        const migration=last?`${last.schema}.${last.table} · ${last.state==='succeeded'?'Complete':last.state.replaceAll('_',' ')}`:'No table migrations';
        if(!controller.signal.aborted){setOrchestration({topology,migration,graph});setOrchestrationError(false);}
      }catch{if(!controller.signal.aborted)setOrchestrationError(true);}finally{running=false;}
    }
    void update();const timer=setInterval(()=>void update(),10000);
    const resume=()=>void update();document.addEventListener('visibilitychange',resume);window.addEventListener('online',resume);window.addEventListener('focus',resume);
    return()=>{controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume);window.removeEventListener('focus',resume);};
  },[clusterId]);
  const [capacityError,setCapacityError]=useState("");
  const databaseIds=databases.map(database=>database.id).join(',');
  const verified = databases.filter(database => database.status === "connected").length;
  const latest = databases.map(database => Date.parse(database.verifiedAt)).filter(Number.isFinite).sort((a,b) => b-a)[0];
  useEffect(()=>{
    const ids=databaseIds.split(',').filter(Boolean),controller=new AbortController();
    let active=true,running=false,timer:ReturnType<typeof setTimeout>;
    const interval=Math.max(30000,ids.length*10000);
    async function update(){
      if(!active||running)return;
      clearTimeout(timer);
      if(document.hidden||!navigator.onLine){timer=setTimeout(update,interval);return;}
      running=true;
      const failures:string[]=[];
      for(const databaseId of ids){
        if(!active)break;
        try{
          const response=await dashboardFetch(`/api/clusters/${clusterId}/databases/${databaseId}/observe`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:controller.signal});
          if(!response.ok){const result=await response.json();throw Error(result.error??'Measurements are temporarily unavailable.');}
        }catch(error){if(active)failures.push((error as Error).message);}
      }
      running=false;
      if(active){setCapacityError([...new Set(failures)].join(' '));onRefresh();timer=setTimeout(update,interval);}
    }
    const resume=()=>{if(!document.hidden)void update();};
    timer=setTimeout(update,0);document.addEventListener('visibilitychange',resume);window.addEventListener('online',resume);
    return()=>{active=false;clearTimeout(timer);controller.abort();document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume);};
  },[clusterId,databaseIds,onRefresh]);

  const loadingFacts = !orchestration && !orchestrationError;
  const facts = [
    {label: "Compute", value: compute?.clusterId === clusterId ? compute.name : null, loading: compute?.clusterId !== clusterId, Icon: Cpu},
    {label: "Topology", value: orchestration?.topology, loading: loadingFacts, Icon: TreeStructure},
    {label: "Last migration", value: orchestration?.migration, loading: loadingFacts, Icon: ArrowsLeftRight},
    {label: "Last checked", value: latest ? new Date(latest).toLocaleString() : "Not checked", Icon: Clock},
  ];


  const measured = databases.filter(db=>typeof db.capacityBytes==="number");
  const used = measured.reduce((sum,db)=>sum+(db.capacityBytes??0),0);
  const allocation = compute?.clusterId===clusterId ? compute.allocated : undefined;
  const loadingCapacity = compute?.clusterId!==clusterId && databases.every(db=>db.adapter==="pollybase");
  const capacity = allocation && allocation>0 && Number.isFinite(allocation) &&
    measured.length===databases.length && databases.every(db=>db.adapter==="pollybase") ? allocation : null;
  const [showAll,setShowAll] = useState(false);
  return <div className={styles.layout}>
    <header className={styles.identity}>
      <div className={styles.clusterInfo}>
        <ClusterApiConnection key={clusterId} clusterId={clusterId} keysHref={keysHref} policiesHref={policiesHref}>
          <div className={styles.title}>
            <h1>{name}</h1>
          </div>
        </ClusterApiConnection>
        <DatabaseHealth databases={databases}/>
      </div>
      <div className={styles.resources}>
        <div className={styles.storage}>
          <span>Storage used</span>
          <strong>{measured.length ? formatDatabaseBytes(used) : "—"}
            {capacity && <small> / {formatDatabaseBytes(capacity)}</small>}
          </strong>
          {measured.length!==databases.length && <small>{measured.length} of {databases.length} measured</small>}
        </div>
        <div className={styles.availability}>
          <span>Cluster storage <b>{verified} / {databases.length} online</b></span>
          {capacity ? <div className={styles.usage}>
            <div className={styles.track} role="meter" aria-label="Allocated storage used"
              aria-valuemin={0} aria-valuemax={capacity} aria-valuenow={Math.min(used,capacity)}
              aria-valuetext={formatDatabaseBytes(used)+" of "+formatDatabaseBytes(capacity)}>
              <div className={styles.fill} style={{width: Math.min(100,100*used/capacity)+"%"}}/>
            </div>
            <span>{Math.round(100*used/capacity)}% used</span>
          </div> : loadingCapacity ? (
            <div className={styles.usage} role="status" aria-label="Loading storage allocation">
              <div className={styles.track} aria-hidden="true"/>
              <span>—</span>
            </div>
          ) : <span>Storage limit unavailable</span>}
        </div>
        <div className={styles.inventory}>
          <ul aria-label="Storage by database">
            {(showAll ? databases : databases.slice(0,2)).map(db=>{
              const online = db.status==="connected";
              const status = online ? "Online" : "Not verified";
              return <li key={db.id}>
                <i data-online={online} role="img" aria-label={status} title={status}/>
                <span title={db.name}>{db.name}</span>
                <b>{typeof db.capacityBytes==="number" ? formatDatabaseBytes(db.capacityBytes)
                  : db.capacityCheckedAt ? "Unavailable" : "Measuring…"}</b>
              </li>;
            })}
          </ul>
          {databases.length>2 && <button type="button" aria-expanded={showAll} onClick={()=>setShowAll(open=>!open)}>
            {showAll ? "Show less" : "+"+(databases.length-2)+" more"}
          </button>}
        </div>
      </div>
    </header>
    <DatabaseAnalytics key={clusterId} clusterId={clusterId} databases={databases} manageHref={databasesHref}
      capacityError={capacityError}
      topology={<DatabaseOverviewCanvas databases={databases} graph={orchestration?.graph ?? null}
        topologyHref={topologyHref} unavailable={orchestrationError}/>}
      details={<details className={styles.details}>
        <summary><CaretRight size={15}/>Cluster details
          {orchestrationError && <span className={styles.warning}>Update delayed</span>}
        </summary>
        <dl>{facts.map(({label, value, loading, Icon}) =>
          <div key={label}>
            <dt><Icon size={16} aria-hidden="true"/>{label}</dt>
            <dd>{loading ? "Loading..." : value ?? "Status unavailable"}</dd>
          </div>
        )}</dl>
        {orchestrationError && <p role="status" className={styles.warning}>
          {orchestration ? "Showing the last known topology and migration. Retrying automatically." : "Retrying topology and migration checks."}
        </p>}
      </details>}/>
  </div>;
}
