"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";

import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import RoundedSelect from './rounded-select';
import {MONITORING_INTERVAL_MS,monitoringReport,type MonitoringDatabase} from '../../lib/clusters/monitoring';
import WorkspaceTabs from './workspace-tabs';
import {MonitoringOverview,MonitoringUsage} from './monitoring-insights';
import MonitoringPerformance from './monitoring-performance';
import MonitoringSkeleton from './monitoring-skeleton';
import base from './workspace-policies.module.css';
import styles from './workspace-monitoring.module.css';

export default function WorkspaceMonitoring({clusterId,databasesHref}:{clusterId:string;databasesHref:string}){
 const [data,setData]=useState<MonitoringDatabase[]|null>(null),[hours,setHours]=useState(24),[error,setError]=useState(''),[updated,setUpdated]=useState<Date|null>(null);
 useEffect(()=>{
  const controller=new AbortController();let pending=false,lastAttempt=0,timer:ReturnType<typeof setTimeout>|undefined;
  async function refresh(){
   if(pending||document.hidden||controller.signal.aborted||Date.now()-lastAttempt<MONITORING_INTERVAL_MS)return;pending=true;lastAttempt=Date.now();clearTimeout(timer);
   try{const response=await dashboardFetch('/api/clusters/'+clusterId+'/monitoring',{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});const body=await response.json();if(!response.ok)throw Error(body.error||'Monitoring unavailable.');if(!controller.signal.aborted){setData(body.databases);setError('');setUpdated(new Date())}}
   catch(e){if(!controller.signal.aborted)setError((e as Error).message)}finally{pending=false;if(!controller.signal.aborted)timer=setTimeout(()=>void refresh(),Math.max(0,MONITORING_INTERVAL_MS-(Date.now()-lastAttempt)))}
  }
  void refresh();window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);return()=>{controller.abort();clearTimeout(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)};
 },[clusterId]);
 const now=updated?.getTime()??0;
 const report=useMemo(()=>monitoringReport(data??[],now,hours),[data,now,hours]);
 const overview=<MonitoringOverview key={clusterId} report={report} now={now} hours={hours}/>;
 const performance=<MonitoringPerformance key={clusterId} databases={report.rows} now={now} hours={hours}/>;
 const usage=<MonitoringUsage key={clusterId} report={report} now={now} hours={hours}/>;
 return <div className={base.policies}><header className={base.header}><div><h1>Monitoring</h1><p>Database health, transaction activity, probe latency and storage.</p></div><div className={styles.select}><RoundedSelect aria-label="Monitoring time range" value={hours} onChange={e=>setHours(Number(e.target.value))}><option value={1}>Last hour</option><option value={24}>Last 24 hours</option><option value={168}>Last 7 days</option></RoundedSelect></div></header>
 {error&&<p role="alert" className={styles.error}>{error} {data&&'Showing the last loaded observations.'}</p>}
 {data!==null&&!data.length?<section className={styles.card}><h2>Connect your first database</h2><p>Monitoring starts automatically for connected PostgreSQL databases.</p><Link className={base.primary} href={databasesHref}>Connect database</Link></section>:<><WorkspaceTabs dock urlKey="option" label="Monitoring views" items={[{id:'overview',label:'Overview',className:styles.panel,content:data===null?<MonitoringSkeleton view="overview"/>:overview},{id:'performance',label:'Performance',className:styles.panel,content:data===null?<MonitoringSkeleton view="performance"/>:performance},{id:'usage',label:'Usage',className:styles.panel,content:data===null?<MonitoringSkeleton view="usage"/>:usage}]}/></>}
 </div>;
}
