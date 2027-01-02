"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";

import Link from "./workspace-link";
import {useEffect,useState} from "react";
import {Toaster} from "sonner";
import {toast} from "@/lib/notifications/toast";
import {CaretDown,CheckCircle,WarningCircle} from '@phosphor-icons/react';
import {takeDatabaseNotice} from '@/lib/clusters/database-notice';
import noticeStyles from './sharding-runtime-panel.module.css';
import ConnectionIcon from "./connection-icon";
import { DatabaseHealthTable } from "./connected-overview";
import DatabaseProviderIcon from "./database-provider-icon";
import {DatabaseTableSkeleton} from './cluster-overview-skeleton';
import {databaseProviderLabels,type RegisteredDatabase} from '@/lib/clusters/database-overview';
import styles from "./workspace-databases.module.css";

const adapters = [
  ["pollybase","Pollybase", "PollyDB · Shared plan storage"],
  ["postgres","AWS RDS", "PostgreSQL · Verified TLS"],
  ["neon","Neon", "Serverless Postgres · Pooled"],
  ["supabase","Supabase", "Postgres · Direct & Supavisor"],
  ["mongo","MongoDB Atlas", "SRV URI · Replica sets"],
];

type SQLRecovery={policyId:string;revision:number;tables:string[];members?:string[]};
async function listDatabases(clusterId:string,signal?:AbortSignal):Promise<{databases:RegisteredDatabase[];pendingSQL?:SQLRecovery[]}>{
  const response=await dashboardFetch(`/api/clusters/${clusterId}/databases`,{cache:'no-store',signal});
  if(!response.ok)throw Error('Could not load saved database connections.');
  return response.json();
}

export default function WorkspaceDatabases({ connected, connectHref,clusterId }: { connected: boolean; connectHref: string;clusterId:string }) {
  const [rows,setRows]=useState<RegisteredDatabase[]>([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState(''),[confirm,setConfirm]=useState('');
  const [error,setError]=useState<{title:string;description:string}|null>(null);
  const [attempt,setAttempt]=useState(0);
  const [loadFailed,setLoadFailed]=useState(false);
  const [recoveries,setRecoveries]=useState<SQLRecovery[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  function toggleDetails(id: string) {
    if (confirm === id) setConfirm('');
    setExpanded(previous => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  const [review,setReview]=useState('');
  const pending=confirm?recoveries.find(item=>item.members?.includes(confirm)):undefined;
  const selected=rows.find(row=>row.id===confirm);
  const noticeToaster=`database-connections-${clusterId}`;
  useEffect(()=>{
    if(!error)return;
    const id=`${noticeToaster}-error`;
    toast.error(error.title,{
      id,toasterId:noticeToaster,description:error.description,duration:10000,
      icon:<WarningCircle size={20} weight="fill" className={styles.errorIcon}/>
    });
    return()=>{toast.dismiss(id)};
  },[error,noticeToaster]);
  useEffect(()=>{
    const timer=setTimeout(()=>{
      const notice=takeDatabaseNotice(clusterId);if(!notice)return;
      toast.success(notice.kind==='provisioning'?'PollyDB provisioning started':notice.kind==='created'?'PollyDB created':'Database connected',{
        id:`${noticeToaster}-connected`,toasterId:noticeToaster,duration:4500,
        icon:<CheckCircle size={20} weight="fill" className={styles.noticeIcon}/>,
        description:notice.kind==='provisioning'?`${notice.name} · Preparing isolated storage.`:`${notice.name} · ${notice.kind==='created'?'Your partition is ready.':'Connection verified and saved.'}`
      });
    },0);
    return()=>{clearTimeout(timer);toast.dismiss(`${noticeToaster}-connected`)};
  },[clusterId,noticeToaster]);
  useEffect(()=>{
    const controller=new AbortController();
    listDatabases(clusterId,controller.signal)
      .then(({databases,pendingSQL})=>{
        if(controller.signal.aborted)return;
        setLoadFailed(false);
        setRows(databases);
        setRecoveries(pendingSQL??[]);
      })
      .catch(()=>{
        if(controller.signal.aborted)return;
        setLoadFailed(true);
        setError({title:'Could not load databases',description:'Refresh the database list to try again.'});
      })
      .finally(()=>{if(!controller.signal.aborted)setLoading(false)});
    return()=>controller.abort();
  },[clusterId,attempt]);
  async function act(id:string,remove=false){
    if(busy)return;
    setBusy(id);
    setError(null);
    let refresh=!remove; // Failed probes can also update the saved verification status.
    try{
      const response=await dashboardFetch(`/api/clusters/${clusterId}/databases/${id}${remove?'':'/test'}`,{method:remove?'DELETE':'POST',headers:{'Content-Type':'application/json'},body:remove?undefined:'{}'});
      if(!response.ok){
        if(remove&&response.status===409)refresh=true;
        const result=await response.json().catch(()=>null);
        throw Error(result?.error||'Please try again.');
      }
      if(remove){
        setRows(current=>current.filter(row=>row.id!==id));
        toast.success('Database disconnected',{id:`${noticeToaster}-connected`,toasterId:noticeToaster,
          icon:<CheckCircle size={20} weight="fill" className={styles.noticeIcon}/>,description:rows.find(row=>row.id===id)?.name});
        refresh=true;
      }
      setConfirm('');
    }catch(e){
      setError({title:remove?'Could not disconnect database':'Connection test failed',description:e instanceof Error?e.message:'Please try again.'});
    }finally{
      if(refresh){
        try{
          const {databases,pendingSQL}=await listDatabases(clusterId);
          setRows(databases);
          setRecoveries(pendingSQL??[]);
        }
        catch{setError(current=>current??{title:'Could not refresh databases',description:'Reload the page for the latest connection status.'})}
      }
      setBusy('');
    }
  }
  async function restoreSQL({policyId,revision,tables}:SQLRecovery){
    if(busy)return;
    setBusy(policyId);
    setError(null);
    try{
      const response=await dashboardFetch(`/api/clusters/${clusterId}/topology/policies/${policyId}`,{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name:'Restore direct SQL',revision})
      });
      const result=await response.json().catch(()=>null);
      if(!response.ok||!result?.released)throw Error(result?.error||'Refresh the database list and try again.');
      setRecoveries(list=>list.filter(item=>item.policyId!==policyId));
      setReview('');
      toast.success('Direct SQL restored',{id:`${noticeToaster}-connected`,toasterId:noticeToaster,
        icon:<CheckCircle size={20} weight="fill" className={styles.noticeIcon}/>,description:tables.join(', ')});
    }catch(e){
      setError({title:'Could not restore direct SQL',description:e instanceof Error?e.message:'Please try again.'});
    }finally{setBusy('')}
  }
  const connect = <><ConnectionIcon />Connect database</>;

  return <>
    <Toaster id={noticeToaster} position="top-right" className={noticeStyles.initializationToaster} duration={4500} visibleToasts={1} closeButton swipeDirections={[]} toastOptions={{unstyled:true,classNames:{toast:`${noticeStyles.initializationToast} ${styles.connectionNotice}`,title:noticeStyles.initializationToastTitle,description:noticeStyles.initializationToastDescription,closeButton:noticeStyles.initializationToastClose}}}/>
    <section className={styles.header}>
      <div><div className={styles.title}><h1>Databases</h1><span>{connected?4:loading||loadFailed?"…":rows.length} registered</span></div><p>Create a Pollybase database or manage connected database instances in this cluster.</p></div>
      <Link className={styles.primary} href={connectHref}>{connect}</Link>
    </section>
    {recoveries.map(item=><section className={styles.recovery} key={item.policyId}>
      <div><h2>{pending===item?`Restore direct SQL before disconnecting ${selected?.name}`:'Restore direct SQL after policy deletion'}</h2>
        <p>{item.tables.join(', ')}</p>
        {(pending===item||review===item.policyId)&&<p>Pollybase will rebuild the original tables with all verified rows and restore their permissions. Other databases will keep their local rows. Writes will no longer sync between databases.</p>}
        {pending===item&&<p role="status">Once all affected tables are restored, confirm the disconnection below.</p>}
      </div>
      {pending===item||review===item.policyId?<div>
        <button disabled={!!busy} onClick={()=>{setReview('');setConfirm('')}}>Cancel</button>
        <button className={styles.primary} disabled={!!busy} onClick={()=>void restoreSQL(item)}>{busy===item.policyId?'Restoring…':'Confirm restore'}</button>
      </div>:<button className={styles.primary} disabled={!!busy} onClick={()=>{setConfirm('');setReview(item.policyId)}}>Restore direct SQL</button>}
    </section>)}
    {connected ? <DatabaseHealthTable /> : loading?<DatabaseTableSkeleton/>:loadFailed&&!rows.length?
      <section className={styles.empty}>
        <h2>Database list unavailable</h2>
        <button className={styles.primary} onClick={()=>{setError(null);setLoadFailed(false);setLoading(true);setAttempt(value=>value+1)}}>Retry</button>
      </section>
    :rows.length ? <div className={styles.table}>
      <table aria-label="Registered databases">
        <thead><tr><th scope="col">Database</th><th scope="col">Provider / region</th><th scope="col">Last verification</th><th scope="col">Actions</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.id} data-expanded={expanded.has(row.id)}>
          <td>
            <button type="button" className={styles.summary} aria-expanded={expanded.has(row.id)}
              onClick={() => toggleDetails(row.id)}>
              <DatabaseProviderIcon adapter={row.adapter} size={22}/>
              <span>
                <strong>{row.name}</strong>
                <span className={styles.verification} data-verified={row.status === 'connected'}>
                  {row.status === 'connected' ? 'Verified' : 'Unreachable'} · {row.region || databaseProviderLabels[row.adapter] || row.adapter}
                </span>
              </span>
              <CaretDown size={17} aria-hidden="true"/>
            </button>
            <strong className={styles.providerName}><DatabaseProviderIcon adapter={row.adapter} size={18}/>{row.name}</strong>
            <div className={styles.detail}><small>{row.host} · {row.database}</small></div>
          </td>
          <td><div className={styles.detail}><div>
            <span className={styles.fieldLabel}>Provider / region</span>
            {databaseProviderLabels[row.adapter] ?? row.adapter}
            <small>{row.region || 'No region specified'}</small>
          </div></div></td>
          <td><div className={styles.detail}><div>
            <span className={styles.fieldLabel}>Last verification</span>
            <span className={styles.verification} data-verified={row.status === 'connected'}>
              {row.status === 'connected' ? 'Verified' : 'Unreachable'} · {row.latencyMs} ms
            </span>
            <small>{new Date(row.verifiedAt).toLocaleString()} · {row.adapter === 'pollybase' ? 'PollyDB managed storage' : row.status === 'connected' ? 'TLS verified' : 'Last successful verification'}</small>
          </div></div></td>
          <td><div className={styles.detail}><div>
            <button disabled={!!busy} onClick={() => void act(row.id)}>{busy === row.id ? 'Working…' : 'Test connection'}</button>
            {confirm === row.id ? <>
              {pending ? <small>Restore direct SQL above first</small> : <button disabled={!!busy} onClick={() => void act(row.id,true)}>Confirm disconnect</button>}
              <button disabled={!!busy} onClick={() => setConfirm('')}>Cancel</button>
            </> : <button disabled={!!busy} onClick={() => {setReview('');setConfirm(row.id)}}>Disconnect</button>}
          </div></div></td>
        </tr>)}</tbody>
      </table>
    </div> :<section className={styles.empty}>
      <span className={styles.icon}><ConnectionIcon /></span>
      <div><h2>No databases connected yet</h2><p>Add an external PostgreSQL, Neon, Supabase, or MongoDB Atlas instance via connection string or host credentials. Database changes require explicit policy approval.</p></div>
      <Link className={styles.primary} href={connectHref}>{connect}</Link>
    </section>}
    <section className={styles.adapters}><h2>Supported provider adapters</h2><div>{adapters.map(([adapter,name, detail]) => <article key={name}><h3 className={styles.providerName}><DatabaseProviderIcon adapter={adapter}/>{name}</h3><p>{detail}</p></article>)}</div></section>

  </>;
}

