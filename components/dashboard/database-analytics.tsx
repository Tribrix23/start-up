"use client";
import { dashboardFetch, reconnected } from "@/lib/dashboard/dashboard-fetch";

import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowRight, WarningCircle } from "@phosphor-icons/react";
import SpotlightCard from "@/components/landing/react-bits/SpotlightCard";
import { databaseMetrics, queryWindow, type ProbeHistory } from "@/lib/clusters/database-metrics";
import { databaseProviderLabels, formatDatabaseBytes, type RegisteredDatabase } from "@/lib/clusters/database-overview";
import Image from "next/image";
import { regionFlagPath, regionName } from "@/lib/clusters/region-flag";
import DatabaseProviderIcon from "./database-provider-icon";
import DatabaseMetricChart, { MetricPreview } from "./database-metric-chart";
import Link from "./workspace-link";
import s from "./database-analytics.module.css";

type Props = {
  clusterId: string;
  databases: RegisteredDatabase[];
  capacityError: string;
  manageHref: string;
  topology: ReactNode;
  details: ReactNode;
};

const metrics = [
  { label: "Total queries", title: "Query history", detail: "Cumulative PollyDB operations and provider calls since tracking began or counters reset.", empty: "No query counters reported." },
  { label: "P95 connection latency", title: "P95 connection latency", detail: "Running 95th percentile of successful connection checks in the last 24 hours.", empty: "No successful connection checks recorded." },
  { label: "Probe success rate", title: "Hourly probe success rate", detail: "Percentage of recorded database checks that passed each hour. Hours without checks are excluded.", empty: "Waiting for database probes." },
];
function Region({code}: {code: string}) {
  const name = regionName(code);
  return <span className={s.location} title={code}>
    <Image src={regionFlagPath(code)} width={24} height={16} alt=""/>
    <span>{name}{name!==code && <small>{code}</small>}</span>
  </span>;
}

function measured(at?: string | null) {
  if (!at || !Number.isFinite(Date.parse(at))) return "Not measured";
  return new Date(at).toLocaleString(undefined, {month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
}

function DbName({database}: {database: Pick<RegisteredDatabase, "name" | "adapter">}) {
  return <span className={s.dbName}><DatabaseProviderIcon adapter={database.adapter} size={17}/><span title={database.name}>{database.name}</span></span>;
}

function Sparkline({points, color}: {points:number[]; color:string}) {
  const id=useId();
  const low=Math.min(...points), high=Math.max(...points);
  const y=(value:number)=>high===low ? 14 : 25-22*(value-low)/(high-low);
  const line=points.map((value,i)=>[i*180/(points.length-1),y(value)].join(",")).join(" ");
  return <svg viewBox="0 0 180 28" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop stopColor={color} stopOpacity=".2"/>
        <stop offset="1" stopColor={color} stopOpacity="0"/>
      </linearGradient>
    </defs>
    <polygon points={"0,28 "+line+" 180,28"} fill={"url(#"+id+")"}/>
    <polyline points={line} fill="none" stroke={color} strokeWidth="1.35" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
  </svg>;
}

function SavedQueries({clusterId}:{clusterId:string}) {
  const [queries,setQueries]=useState<{id:string;name:string;sql:string}[] | null>(null);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    async function load(){
      try {
        const response=await dashboardFetch("/api/clusters/"+encodeURIComponent(clusterId)+"/queries",{
          cache:"no-store",signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])
        });
        if(!response.ok)throw Error();
        const data=await response.json();
        if(!Array.isArray(data))throw Error();
        if(!controller.signal.aborted)setQueries(data);
      } catch {
        if(!controller.signal.aborted)setFailed(true);
      }
    }
    void load();
    return ()=>controller.abort();
  },[clusterId]);
  return <div className={s.savedQueries}>
    {queries?.length ? queries.map(query=>
      <details key={query.id}>
        <summary>{query.name}</summary>
        <pre><code>{query.sql}</code></pre>
      </details>
    ) : <p role="status">{failed ? "Could not load saved queries." : queries ? "No SQL saved for this cluster yet." : "Loading saved queries…"}</p>}
  </div>;
}

export default function DatabaseAnalytics({ clusterId, databases, capacityError, manageHref, topology, details }: Props) {
  const [selected,setSelected] = useState(0);
  const [saved,setSaved] = useState(false);
  const [hours,setHours] = useState(24);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  const [history,setHistory]=useState<{at:number;databases:ProbeHistory[]}|null>(null);
  const [probeError,setProbeError]=useState(false);
  const canProbe=databases.some(db=>db.adapter!=="mongo"&&(db.adapter!=="pollybase"||!db.pollydbIsolation||db.pollydbIsolation==="ready"));
  const hasPollyDB=databases.some(db=>db.adapter==='pollybase');
  useEffect(()=>{
    if(!canProbe)return;
    const controller=new AbortController();
    let busy=false;
    async function refresh(){
      if(busy||document.hidden||!navigator.onLine)return;
      busy=true;
      try{
        const response=await dashboardFetch('/api/clusters/'+clusterId+'/monitoring',{
          cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])
        });
        if(!response.ok)throw Error();
        const body=await response.json();
        if(!Array.isArray(body.databases)||!body.databases.every((db:ProbeHistory)=>Array.isArray(db?.samples)))throw Error();
        if(!controller.signal.aborted){setHistory({at:Date.now(),databases:body.databases});setProbeError(false)}
      }catch{if(!controller.signal.aborted)setProbeError(true)}
      finally{busy=false}
    }
    void refresh();
    const timer=setInterval(refresh,60000);
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('online',refresh);window.addEventListener(reconnected,refresh);
    return ()=>{
      controller.abort();clearInterval(timer);
      document.removeEventListener('visibilitychange',refresh);
      window.removeEventListener('online',refresh);window.removeEventListener(reconnected,refresh);
    };
  },[clusterId,canProbe]);
  const readings = useMemo(()=>canProbe&&history?databaseMetrics(databases,history.at,history.databases):databaseMetrics(databases),[databases,canProbe,history]);
  const probeMode=readings.usingProbes||(hasPollyDB&&!readings.samples);
  const cards=probeMode?[metrics[0],{label:'P95 probe latency',title:'P95 probe latency',
    detail:'Running 95th percentile of successful database monitoring queries over the last 24 hours.',
    empty:probeError?'Monitoring unavailable.':'Waiting for successful database probes.'},metrics[2]]:metrics;
  const probeMessage = !canProbe ? "No supported databases" : probeError ? "Monitoring unavailable" : "Awaiting probes";
  const values = [readings.queries,readings.p95,readings.successRate];
  const units = ["", "ms", "%"];
  const notes = [
    readings.queries === null ? "Counters unavailable" : readings.partialQueries ? "Partial count" : "Since tracking or reset",
    probeMode ? (probeError ? (readings.samples?'Last known readings':'Monitoring unavailable') : readings.samples ? readings.samples+(readings.samples===1?' probe':' probes')+' in 24h':'Awaiting probes') :
      readings.samples + (readings.samples === 1 ? " check" : " checks") + " in 24h",
    readings.checks ? readings.passed+" of "+readings.checks+" passed"+(probeError?" · Last known":" in 24h") : probeMessage,
  ];
  const current = cards[selected];
  const series = readings.series.map((data,index)=>index===0 ? queryWindow(databases,readings,hours) : data.filter(point=>point.at >= readings.now - hours * 3600000));
  const points = series[selected];
  const snapshotOnly=selected===0 && points.length===1 && !readings.series[0].some(point=>point.at>=readings.now-hours*3600000);
  const showSaved = selected===0 && saved;
  const showLatency = databases.some(db=>db.adapter!=="pollybase");
  // Only the latest registration for each shared telemetry source contributes to the total.
  const queries = new Map(readings.groups.map(group=>[group.id,group.queries]));
  return <div className={s.overview}>
    <dl className={s.trends} aria-label="Probe trends over 24 hours">
      {readings.trends.map(({label,value,unit,points},index)=>
        <div key={label} title="Last 24 hours · Hourly readings">
          <dt>{label}</dt>
          <dd>
            {value===null ? "—" : value.toLocaleString(undefined,{maximumFractionDigits:2})+unit}
            {points.length>1
              ? <Sparkline points={points} color={["#6353ff","#00ae94","#3485ff"][index]}/>
              : <small>{points.length ? "One hour sampled" : readings.checks ? "No timings" : probeMessage}</small>}
          </dd>
        </div>
      )}
    </dl>
    <div className={s.topology}>{topology}</div>
    <section className={s.card+" "+s.performance} aria-label="Cluster performance">
      <SpotlightCard className={s.tabs} theme="light" intensity={0.1} spotlightSize={195} spotlightColor="var(--dashboard-accent)" proximity={0} flare={false} borderGlow={0} role="tablist" aria-orientation="horizontal" aria-label="Cluster telemetry metrics">
        {cards.map(({label},index)=>{
          const value = values[index];
          return <button type="button" key={label} role="tab" id={id+"-tab-"+index} ref={el=>{tabs.current[index]=el;}}
            aria-selected={selected===index} aria-controls={id+"-chart"} tabIndex={selected===index?0:-1}
            onClick={()=>setSelected(index)} onKeyDown={event=>{
              const next = ({ArrowRight:(index+1)%3,ArrowLeft:(index+2)%3,ArrowDown:(index+1)%3,ArrowUp:(index+2)%3,Home:0,End:2} as Record<string,number>)[event.key];
              if(next===undefined)return;
              event.preventDefault();setSelected(next);tabs.current[next]?.focus();
            }}>
            <span className={s.tabText}>
            <span className={s.label}>{label}</span>
            <strong key={value}>{value===null?"—":value.toLocaleString(undefined,{maximumFractionDigits:2})}{units[index]&&value!==null&&<small>{index===1?" ":""}{units[index]}</small>}</strong>
            </span>
            <span key={hours} className={s.preview} aria-hidden="true">
              <MetricPreview points={series[index]} percentage={index===2}/>
            </span>
          </button>;
        })}
        <span aria-hidden="true" className={s.indicator} style={{transform:"translateX("+selected*100+"%)"}}/>
      </SpotlightCard>
      <div className={s.chartPanel} role="tabpanel" id={id+"-chart"} aria-labelledby={id+"-tab-"+selected}>
        <div className={s.header}>
          <h2>{showSaved ? "Saved SQL" : current.title}</h2>
          <div className={s.tools}>
            {selected===0 && <button className={s.queryToggle} type="button" onClick={()=>setSaved(!saved)}>
              {saved ? "Query history" : "Saved SQL"}
            </button>}
            {!showSaved && <div className={s.range} role="group" aria-label="Chart time range">{[1,6,24].map(h=><button key={h} type="button" aria-pressed={h===hours} onClick={()=>setHours(h)}>{h}h</button>)}</div>}
          </div>
        </div>
        {showSaved ? <>
          <p className={s.detail}>Saved statements, ordered by last edit.</p>
          <SavedQueries clusterId={clusterId}/>
        </> : <>
        <p className={s.detail} title={current.detail}>{snapshotOnly ? "Current count only · No samples in this range" : notes[selected]}</p>
        <DatabaseMetricChart key={selected+"-"+hours} points={points} label={current.label} unit={units[selected]}
          empty={readings.series[selected].length?"No readings in the last "+hours+"h.":selected===2?probeMessage:current.empty}/>
        </>}
      </div>
    </section>
    <section className={s.connections}>
      <div className={s.header}>
        <h2>Connected databases</h2>
        <Link href={manageHref}>Manage all <ArrowRight size={14}/></Link>
      </div>
      <table>
        <thead><tr>{["Database","Region","Queries","Storage","Last checked",...(showLatency ? ["Latency"] : []),"Status"].map(label=>
          <th key={label} scope="col">{label}</th>
        )}</tr></thead>
        <tbody>{databases.map(db=>{
          const verified = db.status==="connected";
          const count = queries.get(db.id);
          const storage = typeof db.capacityBytes==="number" ? formatDatabaseBytes(db.capacityBytes)
            : db.capacityCheckedAt ? "Unavailable" : "Measuring…";
          return <tr key={db.id}>
            <th scope="row">
              <DbName database={db}/>
              <small>{databaseProviderLabels[db.adapter]??db.adapter}</small>
            </th>
            <td data-label="Region">{db.region ? <Region code={db.region}/> : "—"}</td>
            <td data-label="Queries">{!queries.has(db.id) ? "Shared counter" : count?.toLocaleString() ?? "Unavailable"}</td>
            <td data-label="Storage" title={measured(db.capacityCheckedAt)}>{storage}</td>
            <td data-label="Last checked">{measured(db.verifiedAt)}</td>
            {showLatency && <td data-label="Latency">{verified&&db.adapter!=="pollybase"&&Number.isFinite(db.latencyMs)?db.latencyMs.toLocaleString()+" ms":"—"}</td>}
            <td data-label="Status"><span className={s.status} data-verified={verified}><i/>{verified?"Verified":"Last test failed"}</span></td>
          </tr>;
        })}</tbody>
      </table>
      {capacityError&&<p role="status" className={s.warning}><WarningCircle size={16}/>{capacityError} Updates will resume automatically.</p>}
    </section>
    {details}
  </div>;
}
