"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowsLeftRight, ChartLine, Clock, Cpu, TreeStructure } from "@phosphor-icons/react";
import { formatDatabaseBytes, type RegisteredDatabase } from "@/lib/clusters/database-overview";
import DatabaseOverviewCanvas from "./database-overview-canvas";
import DatabaseProviderIcon from "./database-provider-icon";
import DatabaseMetricChart from "./database-metric-chart";
import { databaseMetrics } from "@/lib/clusters/database-metrics";
import { DatabaseHealthTable } from "./connected-overview";
import styles from "./connected-overview.module.css";

const metrics = ["Total Queries", "P95 Connection Latency", "Replication Lag"];

export default function DatabaseConnectedOverview({ name, databases, databasesHref, connectHref, clusterId, onRefresh }: { name: string; databases: RegisteredDatabase[]; databasesHref: string; connectHref: string; clusterId:string; onRefresh:()=>void }) {
  const [selected, setSelected] = useState(0);
  const [refreshing,setRefreshing]=useState(false);
  const [capacityError,setCapacityError]=useState("");
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  const databaseIds=databases.map(database=>database.id).join(',');
  const verified = databases.filter(database => database.status === "connected").length;
  const latest = databases.map(database => Date.parse(database.verifiedAt)).filter(Number.isFinite).sort((a,b) => b-a)[0];
  const readings=databaseMetrics(databases);
  const metricValues=[readings.queries===null?'—':readings.queries.toLocaleString(),readings.p95===null?'—':`${Math.round(readings.p95).toLocaleString()} ms`,readings.lag===null?'—':`${Math.round(readings.lag).toLocaleString()} ms`];
  const metricNotes=[readings.queries===null?'Counter unavailable':readings.partialQueries?'Partial · since reset':'Since statistics reset',`${readings.samples} recent checks`,readings.lag===null?'No lag reported':'Last reported'];
  useEffect(()=>{
    const ids=databaseIds.split(',').filter(Boolean),controller=new AbortController();
    let active=true,running=false,timer:ReturnType<typeof setTimeout>;
    const interval=Math.max(30000,ids.length*10000);
    async function update(){
      if(!active||running)return;
      clearTimeout(timer);
      if(document.hidden||!navigator.onLine){timer=setTimeout(update,interval);return;}
      running=true;setRefreshing(true);
      const failures:string[]=[];
      for(const databaseId of ids){
        if(!active)break;
        try{
          const response=await fetch(`/api/clusters/${clusterId}/databases/${databaseId}/observe`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:controller.signal});
          if(!response.ok){const result=await response.json();throw Error(result.error??'Measurements are temporarily unavailable.');}
        }catch(error){if(active)failures.push((error as Error).message);}
      }
      running=false;
      if(active){setCapacityError([...new Set(failures)].join(' '));setRefreshing(false);onRefresh();timer=setTimeout(update,interval);}
    }
    const resume=()=>{if(!document.hidden)void update();};
    timer=setTimeout(update,0);document.addEventListener('visibilitychange',resume);window.addEventListener('online',resume);
    return()=>{active=false;clearTimeout(timer);controller.abort();document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume);};
  },[clusterId,databaseIds,onRefresh]);

  return <>
    <section className={styles.summary}>
      <div className={styles.identity}>
        <div><div className={styles.title}><h1>{name}</h1><span className={verified === databases.length ? styles.success : styles.warning}><i />{verified === databases.length ? "Connections verified" : "Needs attention"}</span></div><div className={styles.endpoint}><code>Cluster endpoint not provisioned</code><Link href={connectHref}>Connect via CLI</Link></div></div>
        <div className={styles.facts}>
          {[{ label: "COMPUTE", value: `${databases.length} ${databases.length === 1 ? "database" : "databases"} registered`, Icon: Cpu }, { label: "TOPOLOGY", value: "Not configured", Icon: TreeStructure }, { label: "LAST MIGRATION", value: "Not recorded", Icon: ArrowsLeftRight }, { label: "LAST CHECKED", value: latest ? new Date(latest).toLocaleString() : "Not checked", Icon: Clock }].map(({ label, value, Icon }) => <div key={label}><span className={styles.factIcon}><Icon size={18} /></span><div><span>{label}</span><strong>{value}</strong></div></div>)}
        </div>
      </div>
      <DatabaseOverviewCanvas key={clusterId} databases={databases} databasesHref={databasesHref}/>
    </section>
    <section className={styles.analytics}>
      <div className={styles.tabs} role="tablist" aria-label="Cluster telemetry metrics">
        {metrics.map((label, index) => <button key={label} id={`${id}-tab-${index}`} ref={element => { tabs.current[index] = element; }} type="button" role="tab" tabIndex={selected === index ? 0 : -1} aria-selected={selected === index} aria-controls={`${id}-chart`} onClick={() => setSelected(index)} onKeyDown={event => {
          let next = index;
          if (event.key === "ArrowRight") next = (index + 1) % metrics.length;
          else if (event.key === "ArrowLeft") next = (index + metrics.length - 1) % metrics.length;
          else if (event.key === "Home") next = 0;
          else if (event.key === "End") next = metrics.length - 1;
          else return;
          event.preventDefault(); setSelected(next); tabs.current[next]?.focus();
        }}><span>{label}</span><div><strong>{metricValues[index]}</strong><small>{metricNotes[index]}</small></div></button>)}
      </div>
      <div className={styles.chartPanel} role="tabpanel" id={`${id}-chart`} aria-labelledby={`${id}-tab-${selected}`} tabIndex={0}>
        <div className={styles.metricTools}><span>{selected===0?'Tracked statement calls; shared sources counted once.':selected===1?'Successful connection checks, not query execution time.':'Reported replica replay lag; no synthetic readings.'}</span><span className={styles.liveIndicator} role="status"><i/>{refreshing?'Updating…':'Automatic updates'}</span></div>
        <DatabaseMetricChart points={readings.series[selected]} label={metrics[selected]} unit={selected===0?'':'ms'} empty={selected===0?'Query counters are not exposed by this database.':selected===1?'No successful connection checks in the last 24 hours.':'No replication lag is reported by this database.'}/>
      </div>
    </section>
    <section className={styles.barPanels}>
      <div className={styles.panel}><div className={styles.panelHeader}><h2>Queries by database</h2><span>Since statistics reset</span></div>{readings.queries===null?<div className={styles.queryPlaceholder}><ChartLine size={22}/><p>Query counters are unavailable. PostgreSQL requires access to pg_stat_statements.</p></div>:<div className={styles.measuredBars}>{readings.groups.map(database=><div key={database.id}><div><span>{database.name}</span><code>{typeof database.queries==='number'?database.queries.toLocaleString():'Unavailable'}</code></div><div className={styles.track}>{typeof database.queries==='number'&&<span style={{width:`${Math.max(0,database.queries/Math.max(1,...readings.groups.map(group=>group.queries??0))*100)}%`}}/>}</div></div>)}</div>}</div>
      <div className={styles.panel}><div className={styles.panelHeader}><h2>Storage used</h2><span>{refreshing?'Updating…':'Automatic updates'}</span></div><div className={styles.capacities}>{databases.map(database=><div key={database.id}><div><span className={styles.providerName}><DatabaseProviderIcon adapter={database.adapter} size={16}/>{database.name}</span><code>{typeof database.capacityBytes==='number'?`${formatDatabaseBytes(database.capacityBytes)} used`:database.capacityCheckedAt?'Size unavailable':'Measuring…'}</code></div><p className={styles.capacityNote}>{typeof database.capacityBytes==='number'?`Measured ${database.capacityCheckedAt?new Date(database.capacityCheckedAt).toLocaleString():''}`:database.capacityCheckedAt?'The provider did not return a storage measurement.':'Reading storage usage automatically.'}</p></div>)}</div>{capacityError&&<p role="status" className={styles.capacityError}>{capacityError} Updates will resume automatically.</p>}</div>
    </section>
    <DatabaseHealthTable databases={databases} manageHref={databasesHref} />
  </>;
}
