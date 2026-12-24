"use client";

import {useEffect,useState} from 'react';
import Link from 'next/link';
import RoundedSelect from './rounded-select';
import {MONITORING_INTERVAL_MS,MONITORING_MAX_GAP_MS,hourlyMonitoringSamples,monitoringCounter as counter} from '../../lib/clusters/monitoring';
import WorkspaceTabs from './workspace-tabs';
import LatencyChart from './latency-chart';
import MonitoringSkeleton from './monitoring-skeleton';
import DatabaseProviderIcon from './database-provider-icon';
import base from './workspace-policies.module.css';
import styles from './workspace-monitoring.module.css';

type Sample={at:string;ok:boolean;latency:number;bytes:number;commits:number;rollbacks:number;reads:number;hits:number;inserts:number;updates:number;deletes:number;connections:number;reset:string|null};
type Database={id:string;name:string;adapter:string;samples:Sample[]};
const percentile=(values:number[],p:number)=>{const sorted=[...values].sort((a,b)=>a-b);return sorted.length?sorted[Math.max(0,Math.ceil(p*sorted.length)-1)]:null};
const format=(v:number|null,suffix='')=>v===null?'—':Intl.NumberFormat(undefined,{maximumFractionDigits:1,notation:Math.abs(v)>99999?'compact':'standard'}).format(v)+suffix;
const size=(v:number|null)=>v===null?'—':v>=1e9?format(v/1e9,' GB'):format(v/1e6,' MB');
function Bars({title,rows,unit=''}:{title:string;rows:{name:string;value:number|null}[];unit?:string}){
 const max=Math.max(1,...rows.map(r=>r.value??0));
 return <section className={`${styles.card} ${styles.metricCard}`}><h2>{title}</h2>{rows.some(r=>r.value!==null)?<div className={styles.bars}>{rows.map(r=><div key={r.name} className={styles.bar}><span title={r.name}>{r.name}</span><div title={format(r.value,unit)}><i style={{width:(r.value??0)/max*100+'%'}}/></div><strong>{format(r.value,unit)}</strong></div>)}</div>:<p className={styles.empty}>Waiting for enough samples to calculate this metric.</p>}</section>;
}
export default function WorkspaceMonitoring({clusterId,databasesHref}:{clusterId:string;databasesHref:string}){
 const [data,setData]=useState<Database[]|null>(null),[hours,setHours]=useState(24),[error,setError]=useState(''),[updated,setUpdated]=useState<Date|null>(null);
 useEffect(()=>{
  const controller=new AbortController();let pending=false,lastAttempt=0,timer:ReturnType<typeof setTimeout>|undefined;
  async function refresh(){
   if(pending||document.hidden||controller.signal.aborted||Date.now()-lastAttempt<MONITORING_INTERVAL_MS)return;pending=true;lastAttempt=Date.now();clearTimeout(timer);
   try{const response=await fetch('/api/clusters/'+clusterId+'/monitoring',{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});const body=await response.json();if(!response.ok)throw Error(body.error||'Monitoring unavailable.');if(!controller.signal.aborted){setData(body.databases);setError('');setUpdated(new Date())}}
   catch(e){if(!controller.signal.aborted)setError((e as Error).message)}finally{pending=false;if(!controller.signal.aborted)timer=setTimeout(()=>void refresh(),Math.max(0,MONITORING_INTERVAL_MS-(Date.now()-lastAttempt)))}
  }
  void refresh();window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);return()=>{controller.abort();clearTimeout(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)};
 },[clusterId]);
 const now=updated?.getTime()??0;
 const cutoff=now-hours*3600000;
 const databases=(data??[]).map(d=>{
  const samples=hourlyMonitoringSamples(d.samples).filter(s=>+new Date(s.at)>=cutoff),successful=samples.filter(s=>s.ok),last=d.samples.at(-1);
  const commits=counter(samples,'commits'),rollbacks=counter(samples,'rollbacks');
  return {...d,samples,last,successful,commits,rollbacks,fresh:!!last&&now-+new Date(last.at)<MONITORING_MAX_GAP_MS};
 });
 const rows=(value:(d:typeof databases[number])=>number|null)=>databases.filter(d=>d.adapter!=='mongo').map(d=>({name:d.name,value:value(d)}));
 const overview=<>
  <LatencyChart series={databases} now={now} hours={hours}/>
  <div className={styles.grid}><Bars title="Committed transactions" rows={rows(d=>d.commits?.total??null)}/><Bars title="Rolled-back transactions" rows={rows(d=>d.rollbacks?.total??null)}/></div>
  <section className={styles.card}><h2>Database health</h2><div className={styles.tableWrap}><table><thead><tr><th>Database</th><th>Latest observation</th><th>Probe latency</th><th>Successful probes</th></tr></thead><tbody>{databases.map(d=><tr key={d.id}><th><DatabaseProviderIcon adapter={d.adapter} size={18}/>{d.name}</th><td>{d.adapter==='mongo'?'PostgreSQL collector unavailable':!d.last?'Awaiting first sample':!d.fresh?'Sample is stale':d.last.ok?'Reachable':'Probe failed'}</td><td>{d.last?.ok&&d.fresh?format(d.last.latency,' ms'):'—'}</td><td>{d.samples.length?d.successful.length+' / '+d.samples.length:'—'}</td></tr>)}</tbody></table></div></section>
 </>;
 const performance=<>
  <div className={styles.grid}><Bars title="Average committed transactions per second" rows={rows(d=>d.commits?.rate??null)}/><Bars title="Probe latency · p95" unit=" ms" rows={rows(d=>percentile(d.successful.map(s=>s.latency),.95))}/></div>
  <LatencyChart series={databases} now={now} hours={hours}/>
  <p className={styles.note}>Latency measures the monitoring query. Application query latency requires separate instrumentation.</p>
 </>;
 const usage=<><div className={styles.grid}><Bars title="Latest database storage" unit=" MB" rows={rows(d=>d.last?.ok&&d.fresh?d.last.bytes/1e6:null)}/><Bars title="Current database connections" rows={rows(d=>d.last?.ok&&d.fresh?d.last.connections:null)}/></div><section className={styles.card}><h2>Data activity</h2><div className={styles.tableWrap}><table><thead><tr><th>Database</th><th>Inserted rows</th><th>Updated rows</th><th>Deleted rows</th><th>Cache hit rate</th><th>Storage</th></tr></thead><tbody>{databases.map(d=>{const hits=counter(d.samples,'hits'),reads=counter(d.samples,'reads');return <tr key={d.id}><th>{d.name}</th>{(['inserts','updates','deletes'] as const).map(f=><td key={f}>{format(counter(d.samples,f)?.total??null)}</td>)}<td>{hits&&reads&&hits.total+reads.total>0?format(hits.total/(hits.total+reads.total)*100,'%'):'—'}</td><td>{size(d.last?.ok&&d.fresh?d.last.bytes:null)}</td></tr>})}</tbody></table></div></section></>;
 return <div className={base.policies}><header className={base.header}><div><h1>Monitoring</h1><p>Database health, transaction activity, probe latency and storage.</p></div><div className={styles.select}><RoundedSelect aria-label="Monitoring time range" value={hours} onChange={e=>setHours(Number(e.target.value))}><option value={1}>Last hour</option><option value={24}>Last 24 hours</option><option value={168}>Last 7 days</option></RoundedSelect></div></header>
 {error&&<p role="alert" className={styles.error}>{error} {data&&'Showing the last loaded observations.'}</p>}
 {data!==null&&!data.length?<section className={styles.card}><h2>Connect your first database</h2><p>Monitoring starts automatically for connected PostgreSQL databases.</p><Link className={base.primary} href={databasesHref}>Connect database</Link></section>:<><WorkspaceTabs urlKey="option" label="Monitoring views" items={[{id:'overview',label:'Overview',className:styles.panel,content:data===null?<MonitoringSkeleton view="overview"/>:overview},{id:'performance',label:'Performance',className:styles.panel,content:data===null?<MonitoringSkeleton view="performance"/>:performance},{id:'usage',label:'Usage',className:styles.panel,content:data===null?<MonitoringSkeleton view="usage"/>:usage}]}/></>}
 </div>;
}
