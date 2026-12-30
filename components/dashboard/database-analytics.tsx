"use client";
import { dashboardFetch, reconnected } from "@/lib/dashboard/dashboard-fetch";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowRight, Pulse, ChartBar, Database, HardDrives, Timer, WarningCircle } from "@phosphor-icons/react";
import SpotlightCard from "@/components/landing/react-bits/SpotlightCard";
import { databaseMetrics, type ProbeHistory } from "@/lib/clusters/database-metrics";
import { databaseProviderLabels, formatDatabaseBytes, type RegisteredDatabase } from "@/lib/clusters/database-overview";
import DatabaseProviderIcon from "./database-provider-icon";
import DatabaseMetricChart, { Sparkline } from "./database-metric-chart";
import Link from "./workspace-link";
import s from "./database-analytics.module.css";

type Props = {
  clusterId: string;
  databases: RegisteredDatabase[];
  refreshing: boolean;
  capacityError: string;
  manageHref: string;
};

const metrics = [
  { label: "Total queries", Icon: ChartBar, title: "Query history", detail: "Cumulative PollyDB operations and provider calls since tracking began or counters reset.", empty: "No query counters reported." },
  { label: "P95 connection latency", Icon: Timer, title: "P95 connection latency", detail: "Running 95th percentile of successful connection checks in the last 24 hours.", empty: "No successful connection checks recorded." },
  { label: "Probe success rate", Icon: Pulse, title: "Hourly probe success rate", detail: "Percentage of recorded database checks that passed each hour. Hours without checks are excluded.", empty: "Waiting for database probes." },
];
const palette = ["#6355ed", "#20b5a2", "#659af6", "#eaa442", "#b57be9", "#e57591"];
const color = (index: number) => palette[index % palette.length];

function measured(at?: string | null) {
  if (!at || !Number.isFinite(Date.parse(at))) return "Not measured";
  return new Date(at).toLocaleString(undefined, {month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
}

function DbName({database}: {database: Pick<RegisteredDatabase, "name" | "adapter">}) {
  return <span className={s.dbName}><DatabaseProviderIcon adapter={database.adapter} size={17}/><span title={database.name}>{database.name}</span></span>;
}

export default function DatabaseAnalytics({ clusterId, databases, refreshing, capacityError, manageHref }: Props) {
  const [selected,setSelected] = useState(0);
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
  const cards=probeMode?[metrics[0],{label:'P95 probe latency',title:'P95 probe latency',Icon:Timer,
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
  const points = readings.series[selected].filter(point=>point.at >= readings.now - hours * 3600000);
  return <div className={s.overview}>
    <section className={s.card} aria-label="Cluster performance">
      <SpotlightCard className={s.tabs} theme="light" intensity={0.28} spotlightSize={195} spotlightColor="var(--dashboard-accent)" proximity={0} flare={false} borderGlow={0} role="tablist" aria-label="Cluster telemetry metrics">
        {cards.map(({label,Icon},index)=>{
          const value = values[index];
          return <button type="button" key={label} role="tab" id={id+"-tab-"+index} ref={el=>{tabs.current[index]=el;}}
            aria-selected={selected===index} aria-controls={id+"-chart"} tabIndex={selected===index?0:-1}
            onClick={()=>setSelected(index)} onKeyDown={event=>{
              const next = ({ArrowRight:(index+1)%3,ArrowLeft:(index+2)%3,ArrowDown:(index+1)%3,ArrowUp:(index+2)%3,Home:0,End:2} as Record<string,number>)[event.key];
              if(next===undefined)return;
              event.preventDefault();setSelected(next);tabs.current[next]?.focus();
            }}>
            <span className={s.label}><Icon size={17}/>{label}</span>
            <strong>{value===null?"—":value.toLocaleString(undefined,{maximumFractionDigits:2})}{units[index]&&value!==null&&<small>{index===1?" ":""}{units[index]}</small>}</strong>
            <span className={s.note}>{notes[index]}</span>
            <Sparkline points={readings.series[index]}/>
          </button>;
        })}
        <span aria-hidden="true" className={s.indicator} style={{transform:"translateX("+selected*100+"%)"}}/>
      </SpotlightCard>
      <div className={s.chartPanel} role="tabpanel" id={id+"-chart"} aria-labelledby={id+"-tab-"+selected}>
        <div className={s.header}>
          <h2>{current.title}</h2>
          <div className={s.tools}>
            <span className={s.update} data-refreshing={refreshing}><i/>{refreshing?"Updating":"Auto-refresh"}</span>
            <div className={s.range} role="group" aria-label="Chart time range">{[1,6,24].map(h=><button key={h} type="button" aria-pressed={h===hours} onClick={()=>setHours(h)}>{h}h</button>)}</div>
          </div>
        </div>
        <p className={s.detail}>{current.detail}</p>
        <DatabaseMetricChart key={selected+"-"+hours} points={points} label={current.label} unit={units[selected]}
          empty={readings.series[selected].length?"No readings in the last "+hours+"h.":selected===2?probeMessage:current.empty}/>
      </div>
    </section>
    <div className={s.pair}>
      <section className={s.card+" "+s.breakdown}>
        <div className={s.header}><h2><ChartBar size={18}/>Queries by database</h2><span>{readings.partialQueries?"Reported counters":"Since tracking or reset"}</span></div>
        {readings.queries===null?<p className={s.empty}>Query counters are unavailable. PostgreSQL requires access to pg_stat_statements.</p>:
          <ul className={s.bars}>{readings.groups.map(db=>{
            const share = typeof db.queries==="number"&&readings.queries ? db.queries/readings.queries : null;
            return <li key={db.id}>
              <div><DbName database={db}/><b>{db.queries?.toLocaleString()??"Unavailable"}</b><span>{share===null?"—":(share*100).toFixed(1)+"%"}</span></div>
              <div className={s.track} aria-hidden="true"><i style={{transform:"scaleX("+(share??0)+")"}}/></div>
            </li>;
          })}</ul>}
      </section>
      <Storage databases={databases} capacityError={capacityError}/>
    </div>
    <section className={s.card+" "+s.connections}>
      <div className={s.header}><h2><Database size={18}/>Connected databases <span>{databases.length}</span></h2><Link href={manageHref}>Manage all <ArrowRight size={14}/></Link></div>
      <table>
        <thead><tr>{["Database","Provider","Region","Verification","Last checked","Latency"].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{databases.map(db=>{
          const verified = db.status==="connected";
          return <tr key={db.id}>
            <th scope="row"><DbName database={db}/></th>
            <td data-label="Provider">{databaseProviderLabels[db.adapter]??db.adapter}</td>
            <td data-label="Region">{db.region||"—"}</td>
            <td data-label="Verification"><span className={s.status} data-verified={verified}><i/>{verified?"Verified":"Last test failed"}</span></td>
            <td data-label="Last checked">{measured(db.verifiedAt)}</td>
            <td data-label="Latency">{verified&&db.adapter!=="pollybase"&&Number.isFinite(db.latencyMs)?db.latencyMs.toLocaleString()+" ms":"—"}</td>
          </tr>;
        })}</tbody>
      </table>
    </section>
  </div>;
}

function Storage({databases,capacityError}: Pick<Props,"databases"|"capacityError">) {
  const [highlight,setHighlight] = useState<string|null>(null);
  const reported = databases.filter(db=>typeof db.capacityBytes==="number");
  const total = reported.reduce((sum,db)=>sum+(db.capacityBytes??0),0);
  const active = reported.find(db=>db.id===highlight);
  const parts = databases.map((db,index)=>({db,share:total?(db.capacityBytes??0)/total:0,tint:color(index)}));
  const offsets = parts.reduce<number[]>((acc,part)=>{acc.push(acc[acc.length-1]+part.share);return acc;},[0]);
  return <section className={s.card+" "+s.breakdown}>
    <div className={s.header}><h2><HardDrives size={18}/>Storage used</h2><span>{reported.length} of {databases.length} measured</span></div>
    <div className={s.storage}>
      <div className={s.donut} aria-hidden="true">
        <svg viewBox="0 0 120 120">
          <circle cx="60" cy="60" r="52" stroke="var(--line)"/>
          {parts.map(({db,share,tint},i)=>share>0&&<circle key={db.id} cx="60" cy="60" r="52" pathLength="100" stroke={tint}
            strokeDasharray={Math.max(share*95,share*100-(share===1?0:0.65))+" 100"} strokeDashoffset={-offsets[i]*100}
            opacity={active&&active.id!==db.id?0.25:1}/>)}
        </svg>
        <div><strong>{reported.length?formatDatabaseBytes(active?.capacityBytes??total):"—"}</strong><span>{active?.name??(reported.length===databases.length?"Total used":"Measured")}</span></div>
      </div>
      <ul className={s.legend} onPointerLeave={()=>setHighlight(null)}>{parts.map(({db,tint})=>
        <li key={db.id} onPointerEnter={()=>setHighlight(db.id)} onPointerDown={()=>setHighlight(db.id)} onPointerCancel={()=>setHighlight(null)}>
          <i style={{background:tint}}/><div><b>{db.name}</b><small>{measured(db.capacityCheckedAt)}</small></div>
          <span>{typeof db.capacityBytes==="number"?formatDatabaseBytes(db.capacityBytes):db.capacityCheckedAt?"Unavailable":"Measuring…"}</span>
        </li>)}</ul>
    </div>
    {capacityError&&<p role="status" className={s.warning}><WarningCircle size={16}/>{capacityError} Updates will resume automatically.</p>}
  </section>;
}
