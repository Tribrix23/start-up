"use client";

import Link from "./workspace-link";
import {useEffect,useState} from "react";
import {Toaster} from "sonner";
import {toast} from "@/lib/notifications/toast";
import {CheckCircle} from '@phosphor-icons/react';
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

export default function WorkspaceDatabases({ connected, connectHref,clusterId }: { connected: boolean; connectHref: string;clusterId:string }) {
  const [rows,setRows]=useState<RegisteredDatabase[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState(''),[confirm,setConfirm]=useState('');
  const noticeToaster=`database-connections-${clusterId}`;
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
  async function load(){const response=await fetch(`/api/clusters/${clusterId}/databases`,{cache:'no-store'});if(!response.ok)throw Error('Could not load saved database connections.');const result=await response.json();setRows(result.databases);}
  useEffect(()=>{let active=true;fetch(`/api/clusters/${clusterId}/databases`,{cache:'no-store'}).then(async response=>{if(!response.ok)throw Error('Could not load saved database connections.');return response.json();}).then(data=>{if(active)setRows(data.databases);}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[clusterId]);
  async function act(id:string,remove=false){if(busy)return;setBusy(id);setError('');try{const response=await fetch(`/api/clusters/${clusterId}/databases/${id}${remove?'':'/test'}`,{method:remove?'DELETE':'POST',headers:{'Content-Type':'application/json'},body:remove?undefined:'{}'});const result=await response.json();await load();if(!response.ok)throw Error(result.error??'Database action failed.');setConfirm('');}catch(e){setError((e as Error).message);}finally{setBusy('');}}
  const connect = <><ConnectionIcon />Connect database</>;

  return <>
    <Toaster id={noticeToaster} position="top-right" className={noticeStyles.initializationToaster} duration={4500} visibleToasts={1} closeButton swipeDirections={[]} toastOptions={{unstyled:true,classNames:{toast:`${noticeStyles.initializationToast} ${styles.connectionNotice}`,title:noticeStyles.initializationToastTitle,description:noticeStyles.initializationToastDescription,closeButton:noticeStyles.initializationToastClose}}}/>
    <section className={styles.header}>
      <div><div className={styles.title}><h1>Databases</h1><span>{connected?4:loading?"…":rows.length} registered</span></div><p>Create a Pollybase database or manage connected database instances in this cluster.</p></div>
      <Link className={styles.primary} href={connectHref}>{connect}</Link>
    </section>
    {error&&<p role="alert" className={styles.error}>{error}</p>}
    {connected ? <DatabaseHealthTable /> : loading?<DatabaseTableSkeleton/>:rows.length?<div className={styles.table}><table><thead><tr><th>Database</th><th>Provider / region</th><th>Last verification</th><th>Actions</th></tr></thead><tbody>{rows.map(row=><tr key={row.id}><td><strong className={styles.providerName}><DatabaseProviderIcon adapter={row.adapter} size={18}/>{row.name}</strong><small>{row.host} · {row.database}</small></td><td>{databaseProviderLabels[row.adapter]??row.adapter}<small>{row.region||'No region specified'}</small></td><td>{row.status==='connected'?'Verified':'Unreachable'} · {row.latencyMs} ms<small>{new Date(row.verifiedAt).toLocaleString()} · {row.adapter==='pollybase'?'PollyDB managed storage':row.status==='connected'?'TLS verified':'Last successful verification'}</small></td><td><button disabled={!!busy} onClick={()=>void act(row.id)}>{busy===row.id?'Working…':'Test connection'}</button>{confirm===row.id?<><button disabled={!!busy} onClick={()=>void act(row.id,true)}>Confirm disconnect</button><button disabled={!!busy} onClick={()=>setConfirm('')}>Cancel</button></>:<button disabled={!!busy} onClick={()=>setConfirm(row.id)}>Disconnect</button>}</td></tr>)}</tbody></table></div>:<section className={styles.empty}>
      <span className={styles.icon}><ConnectionIcon /></span>
      <div><h2>No databases connected yet</h2><p>Add an external PostgreSQL, Neon, Supabase, or MongoDB Atlas instance via connection string or host credentials. Database changes require explicit policy approval.</p></div>
      <Link className={styles.primary} href={connectHref}>{connect}</Link>
    </section>}
    <section className={styles.adapters}><h2>Supported provider adapters</h2><div>{adapters.map(([adapter,name, detail]) => <article key={name}><h3 className={styles.providerName}><DatabaseProviderIcon adapter={adapter}/>{name}</h3><p>{detail}</p></article>)}</div></section>

  </>;
}

