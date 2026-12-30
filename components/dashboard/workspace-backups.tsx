"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";

import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {ArrowCounterClockwise,CloudArrowUp,DownloadSimple,Plus,ShieldCheck,Trash,X} from '@phosphor-icons/react';
import type {RegisteredDatabase} from '@/lib/clusters/database-overview';
import {formatDatabaseBytes} from '@/lib/clusters/database-overview';
import DatabaseProviderIcon from './database-provider-icon';
import ActionNotice from './action-notice';
import base from './workspace-policies.module.css';
import modal from './workspace-operations.module.css';
import styles from './workspace-backups.module.css';

type Table={policies?:{id:string;name:string}[];logical?:{issues?:string[];references?:string[]};schema:string;name:string;columns:unknown[];blockers:string[];managed?:boolean};
type Selection={schema:string;table:string};
type BackupJob={manifest?:{sourceKind?:string};storageKind:'legacy'|'managed'|'external';storageConnection:string;id:string;kind:'backup'|'restore';state:string;name:string;source:string;target:string;recoverySchema:string;tables:Selection[];rows:number;bytes:number;message:string;createdAt:string;updatedAt:string};
type Snapshot={sharedStorageLimitBytes?:number;managedDatabaseAllocatedBytes?:number;managedStorageLimitBytes:number;managedStorageUsedBytes:number;jobs:BackupJob[];plan:string;limit:number;used:number;storageReady:boolean;storageMessage:string;maxCompressedBytes:number;maxSnapshotBytes:number};
const storageAmount=(bytes:number)=>bytes>=1_000_000_000?`${+(bytes/1_000_000_000).toFixed(2)} GB`:`${+(bytes/1_000_000).toFixed(2)} MB`;
const running=(state:string)=>['queued','running','deleting'].includes(state);
async function api<T>(url:string,body?:unknown,signal?:AbortSignal):Promise<T>{const response=await dashboardFetch(url,{method:body===undefined?'GET':'POST',headers:body===undefined?undefined:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(20000)]):AbortSignal.timeout(20000)});const result=await response.json();if(!response.ok)throw Error(result.error||'Backup service unavailable.');return result}

export default function WorkspaceBackups({clusterId,databases,databasesHref}:{clusterId:string;databases:RegisteredDatabase[]|null;databasesHref:string}){
 const sources=(databases??[]).filter(d=>d.adapter!=='mongo'),pg=sources.filter(d=>d.adapter!=='pollybase'),url=`/api/clusters/${clusterId}/backups`;
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[mode,setMode]=useState<'create'|'restore'|'delete'|null>(null),[chosen,setChosen]=useState<BackupJob|null>(null);
 const [exporting,setExporting]=useState<string|null>(null);
 async function downloadSQL(job:BackupJob){
  if(exporting || !window.confirm('Download this snapshot as unencrypted PostgreSQL data? Store it privately. The file creates a new pollybase_export schema. Review defaults, checks and permissions before switching applications.'))return;
  setExporting(job.id);
  try{
   const {sql}=await api<{sql:string}>(url+'/'+job.id+'/export',{});
   if(!sql?.endsWith('COMMIT;\n'))throw Error('The backup download is incomplete. Please retry.');
   const href=URL.createObjectURL(new Blob([sql],{type:'application/sql'}));
   const link=document.createElement('a');
   link.href=href;
   link.download='pollybase-'+job.id+'.sql';
   link.click();
   window.setTimeout(()=>URL.revokeObjectURL(href),60000);
   announce('Keep this unencrypted file private. Verify the imported rows before changing writers.','SQL download started','success');
  }catch(e){announce((e as Error).message,'Export unavailable','error')}
  finally{setExporting(null)}
 }
 const [policy,setPolicy]=useState('');
 const [source,setSource]=useState(''),[name,setName]=useState(''),[tables,setTables]=useState<Table[]>([]),[selected,setSelected]=useState<string[]>([]),[loading,setLoading]=useState(false),[target,setTarget]=useState(''),[schema,setSchema]=useState(''),[confirmed,setConfirmed]=useState(false),[formError,setFormError]=useState(''),[height,setHeight]=useState<number>();
 const [storageKind,setStorageKind]=useState<'managed'|'external'>('managed'),[storageConnection,setStorageConnection]=useState('');
 const [notice,setNotice]=useState({message:'',title:'',tone:'success' as 'success'|'error',sequence:0});
 const statuses=useRef(new Map<string,string>()),dialog=useRef<HTMLDialogElement>(null),content=useRef<HTMLDivElement>(null),inspection=useRef<AbortController|null>(null);
 const announce=useCallback((message:string,title:string,tone:'success'|'error')=>setNotice(previous=>({message,title,tone,sequence:previous.sequence+1})),[]);
 const refresh=useCallback(async(signal?:AbortSignal)=>{try{const data=await api<Snapshot>(url,undefined,signal);if(signal?.aborted)return;for(const job of data.jobs){const before=statuses.current.get(job.id);if(before&&before!==job.state&&['ready','succeeded','failed','deleted'].includes(job.state))announce(job.message,job.state==='failed'?'Recovery needs attention':job.kind==='restore'?'Restore verified':'Backup updated',job.state==='failed'?'error':'success');statuses.current.set(job.id,job.state)}setSnapshot(data);setError('')}catch(e){if(!signal?.aborted)setError((e as Error).message)}},[url,announce]);
 useEffect(()=>{const controller=new AbortController();let pending=false;const update=async()=>{if(pending||document.hidden)return;pending=true;await refresh(controller.signal);pending=false};void update();const timer=setInterval(()=>void update(),5000);window.addEventListener('focus',update);return()=>{controller.abort();clearInterval(timer);window.removeEventListener('focus',update)}},[refresh]);
 useEffect(()=>()=>inspection.current?.abort(),[]);
 useEffect(()=>{if(mode)dialog.current?.showModal();else dialog.current?.close()},[mode]);
 useLayoutEffect(()=>{const panel=dialog.current,node=content.current;if(!panel||!node)return;const resize=()=>{if(!panel.open)return;const body=node.parentElement,header=panel.querySelector<HTMLElement>(':scope>header'),footer=panel.querySelector<HTMLElement>(':scope>footer');if(!body)return;const padding=getComputedStyle(body);setHeight(Math.min(node.offsetHeight+(header?.offsetHeight??0)+(footer?.offsetHeight??0)+parseFloat(padding.paddingTop)+parseFloat(padding.paddingBottom)+2,innerHeight*.9))};const observer=new ResizeObserver(resize);observer.observe(node);window.addEventListener('resize',resize);return()=>{observer.disconnect();window.removeEventListener('resize',resize)}},[]);
 const dbName=(id:string)=>sources.find(d=>d.id===id)?.name??'Disconnected source';
 const canCreate=!!snapshot&&snapshot.limit>0&&snapshot.used<snapshot.limit&&snapshot.storageReady&&sources.length>0;
 function open(kind:'create'|'restore'|'delete',job:BackupJob|null=null){inspection.current?.abort();setHeight(undefined);setMode(kind);setChosen(job);setName(`Backup ${new Date().toLocaleDateString()}`);setSource('');setPolicy('');setStorageKind('managed');setStorageConnection('');setTables([]);setSelected([]);setTarget('');setSchema(`recovery_${new Date().toISOString().replace(/[-:T]/g,'').slice(0,14)}`);setConfirmed(false);setFormError('');setLoading(false)}
 function dismiss(){if(busy)return;inspection.current?.abort();setMode(null)}
 async function inspect(id:string,pid=''){inspection.current?.abort();const controller=new AbortController();inspection.current=controller;setSource(id);setPolicy(pid);setStorageConnection(current=>current===id?'':current);setTables([]);setSelected([]);setFormError('');setLoading(!!id);if(!id)return;try{const data=await api<{tables:Table[]}>(`/api/clusters/${clusterId}/operations/inspect`,{source:id,policy:pid},controller.signal);if(!controller.signal.aborted)setTables(data.tables)}catch(e){if(!controller.signal.aborted)setFormError((e as Error).message)}finally{if(inspection.current===controller)setLoading(false)}}
 async function submit(){if(busy)return;setBusy(true);setFormError('');try{
  if(mode==='create')await api(url,{name:name.trim(),source,storageKind,storageConnection:storageKind==='external'?storageConnection:undefined,tables:tables.filter(t=>selected.includes(t.name)).map(t=>({schema:t.schema,table:t.name,policy})),confirm:confirmed});
  else if(mode==='restore'&&chosen)await api(`${url}/${chosen.id}/restore`,{target,recoverySchema:schema,confirm:confirmed});
  else if(mode==='delete'&&chosen)await api(`${url}/${chosen.id}/delete`,{confirm:confirmed});
  setMode(null);announce('You can leave this page and return to its progress.','Job queued','success');await refresh();
 }catch(e){setFormError((e as Error).message);announce((e as Error).message,'Could not queue recovery job','error')}finally{setBusy(false)}}
 async function retry(job:BackupJob){try{await api(`${url}/${job.id}/retry`,{});await refresh()}catch(e){announce((e as Error).message,'Could not retry restore','error')}}
 const valid=confirmed&&(mode==='create'?name.trim().length>0&&selected.length>0&&selected.length<=16&&!loading&&(storageKind==='managed'?(snapshot?.managedStorageUsedBytes??0)<(snapshot?.managedStorageLimitBytes??0):!!storageConnection&&storageConnection!==source):mode==='restore'?!!target&&/^[a-z][a-z0-9_]{1,62}$/.test(schema)&&schema!=='public'&&!schema.startsWith('pg_')&&!schema.startsWith('pollybase_'):true);
 const restoreTargets=chosen?.manifest?.sourceKind==='pollydb'?sources:pg;
 const partitionTarget=sources.find(d=>d.id===target)?.adapter==='pollybase';
 const backups=snapshot?.jobs.filter(job=>job.kind==='backup')??[],restores=snapshot?.jobs.filter(job=>job.kind==='restore')??[];
 return <div className={styles.workspace}>
  <ActionNotice {...notice}/>
  <header className={styles.header}><div><span className={modal.eyebrow}>BACKUPS & RECOVERY</span><h2>Restore with confidence.</h2><p>Create encrypted table snapshots and verify a recovery copy before using it.</p></div><button className={base.primary} disabled={!canCreate} onClick={()=>open('create')}><Plus size={16}/>Create backup</button></header>
  {error&&<div className={modal.error} role="alert">{error} <button onClick={()=>void refresh()}>Retry</button></div>}
  {snapshot&&<div className={styles.allowance}><span><ShieldCheck size={17}/>{snapshot.plan} · {snapshot.used} / {snapshot.limit} retained backups across your account</span>{snapshot.limit===0?<Link href="/pricing">Upgrade to enable backups<ArrowCounterClockwise size={14}/></Link>:snapshot.used>=snapshot.limit?<span>Delete a retained backup to free a slot.</span>:<span>Choose private storage or your own provider.</span>}</div>}
  {snapshot&&<div className={styles.storageUsage}><div><strong>Private backup storage</strong><span>{storageAmount(snapshot.managedStorageUsedBytes)} / {storageAmount(snapshot.managedStorageLimitBytes)}</span></div><progress max={Math.max(snapshot.managedStorageLimitBytes,1)} value={snapshot.managedStorageUsedBytes} aria-label="Private backup storage used"/><p>Shares your plan storage with Pollybase databases. {storageAmount(snapshot.managedDatabaseAllocatedBytes??0)} is allocated to databases. External provider storage does not use this allowance.</p></div>}
  {snapshot&&!snapshot.storageReady&&<p className={modal.error} role="alert">{snapshot.storageMessage}</p>}
  {!snapshot&&!error?<div className={modal.skeleton} aria-label="Loading backups"><span/><span/></div>:<>
   {!backups.length?<div className={modal.empty}><span className={modal.emptyIcon}><CloudArrowUp size={24}/></span><h3>No backups yet</h3><p>Back up PollyDB partition records or selected PostgreSQL tables. Restore partition snapshots to an empty PollyDB partition or a new PostgreSQL recovery schema.</p>{snapshot?.limit===0?<Link className={base.primary} href="/pricing">View backup plans</Link>:sources.length?<button className={base.primary} disabled={!canCreate} onClick={()=>open('create')}>Create your first backup</button>:<Link className={base.primary} href={databasesHref}>Connect a database</Link>}</div>:<div className={styles.list}>{backups.map(job=><article className={styles.card} key={job.id}><header><div><h3>{job.name}</h3><span className={styles.source}><DatabaseProviderIcon adapter={sources.find(d=>d.id===job.source)?.adapter??''} size={16}/>{dbName(job.source)} · {new Date(job.createdAt).toLocaleString()}</span></div><span className={styles.badge} data-state={job.state}>{job.state==='ready'?'Verified':job.state}</span></header><div className={styles.metrics}><span>{job.tables.length} {job.tables.length===1?'table':'tables'}</span><span>{job.rows.toLocaleString()} rows</span>{job.bytes>0&&<span>{formatDatabaseBytes(job.bytes)} encrypted</span>}</div><p className={styles.source}>{job.storageKind==='external'?<><DatabaseProviderIcon adapter={pg.find(d=>d.id===job.storageConnection)?.adapter??''} size={16}/>Your provider · {dbName(job.storageConnection)}</>:job.storageKind==='managed'?<><ShieldCheck size={15}/>Pollybase private storage</>:'Server archive'}</p><p className={styles.tables}>{job.tables.map(t=>`${t.schema}.${t.table}`).join(', ')}</p>{running(job.state)&&<progress aria-label={job.message}/>}<p role="status">{job.message}</p><footer><button className={base.primary} disabled={job.state!=='ready'||!snapshot?.storageReady} onClick={()=>open('restore',job)}><ArrowCounterClockwise size={15}/>Restore</button>{job.state==='ready'&&<button type="button" className={base.edit} title="Download PostgreSQL data up to 3 MiB" disabled={exporting!==null} onClick={()=>void downloadSQL(job)}><DownloadSimple size={15}/>{exporting===job.id?'Verifying…':'Export SQL'}</button>}<button className={base.edit} disabled={!['ready','failed'].includes(job.state)} onClick={()=>open('delete',job)}><Trash size={15}/>Delete</button></footer></article>)}</div>}
   {!!restores.length&&<section className={styles.restores}><h3>Restore history</h3>{restores.map(job=><article key={job.id} className={styles.card}><header><div><h3>{job.name}</h3><span className={styles.source}>{dbName(job.target)} → {job.recoverySchema}</span></div><span className={styles.badge} data-state={job.state}>{job.state==='succeeded'?'Verified':job.state}</span></header><p>{job.rows.toLocaleString()} rows · {new Date(job.createdAt).toLocaleString()}</p>{running(job.state)&&<progress aria-label="Restoring backup"/>}<p role="status">{job.message}</p>{job.state==='failed'&&<button className={base.edit} onClick={()=>void retry(job)}>Retry restore</button>}</article>)}</section>}
  </>}
  <div className={styles.scope}><ShieldCheck size={19}/><p>Snapshots include selected table data, column types, supported defaults and primary keys. Secondary indexes, grants, advanced schema dependencies need their own recovery workflow. Backups are encrypted and stored outside the source database. Restores are verified in a new schema before you use them.</p></div>
  <dialog className={modal.dialog} ref={dialog} style={{height}} aria-labelledby="backup-dialog-title" onCancel={e=>{if(busy)e.preventDefault();else dismiss()}}>
   <header><div><span className={modal.eyebrow}>BACKUPS & RECOVERY</span><h2 id="backup-dialog-title">{mode==='create'?'Create table backup':mode==='restore'?'Restore a recovery copy':'Delete backup'}</h2></div><button type="button" aria-label="Close backup dialog" disabled={busy} onClick={dismiss}><X size={20}/></button></header>
   <div className={modal.body}><div className={modal.bodyInner} ref={content}>
    {mode==='create'?<>
     <label>Backup name<input className={styles.input} value={name} maxLength={100} onChange={e=>setName(e.target.value)}/></label>
     {policy&&<p role="status">Policy snapshot · all members · include related tables</p>}<label>Source database<select value={source} onChange={e=>void inspect(e.target.value)}><option value="">Choose backup source</option>{sources.map(d=><option key={d.id} value={d.id}>{d.name}{d.adapter==='pollybase'?' · PollyDB partition':''}</option>)}</select></label>
     <fieldset className={styles.storageChoices}><legend>Where to store your backup</legend><div>
      <label data-selected={storageKind==='managed'}><input type="radio" name="backup-storage" value="managed" checked={storageKind==='managed'} onChange={()=>setStorageKind('managed')}/><ShieldCheck size={21}/><span><strong>Pollybase managed</strong><small>Private storage · {storageAmount(snapshot?.managedStorageLimitBytes??0)} included</small></span></label>
      <label data-selected={storageKind==='external'}><input type="radio" name="backup-storage" value="external" checked={storageKind==='external'} onChange={()=>setStorageKind('external')}/><CloudArrowUp size={21}/><span><strong>Your own provider</strong><small>Use a separate connected database</small></span></label>
     </div></fieldset>
     {storageKind==='managed'?<p className={styles.storageHint}>{storageAmount(Math.max(0,(snapshot?.managedStorageLimitBytes??0)-(snapshot?.managedStorageUsedBytes??0)))} available across your account. Backups are encrypted in Pollybase’s database and accessible only to your account.</p>:<>
      <label>Backup storage database<select value={storageConnection} onChange={e=>setStorageConnection(e.target.value)}><option value="">Choose your PostgreSQL provider</option>{pg.filter(d=>d.id!==source).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
      {storageConnection&&<span className={styles.source}><DatabaseProviderIcon adapter={pg.find(d=>d.id===storageConnection)?.adapter??''} size={18}/>{dbName(storageConnection)}</span>}
      <p className={styles.storageHint}>Supports connected PostgreSQL, Supabase and Neon databases. We create a private schema containing encrypted backup data. Choose an independent database for recovery. Your provider’s storage charges apply.</p>
      {pg.filter(d=>d.id!==source).length===0&&<Link href={databasesHref}>Connect a separate backup database</Link>}
     </>}
     {loading&&<section className={modal.tableLoading} aria-busy="true"><p role="status">Inspecting source tables…</p><div aria-hidden="true"><span/><span/></div></section>}
     {!!tables.length&&<section className={modal.tableList}><h3>Tables in this snapshot</h3><p>For PollyDB, select records to snapshot the entire partition, including custom-table definitions and rows. Unsupported schemas fail explicitly. For provider databases, select up to 16 compatible tables; include referenced tables and pause policy writes until completion.</p>{tables.map(table=><article className={modal.tableCard} key={table.name}><label className={modal.tableChoice}><input type="checkbox" disabled={policy? !table.logical||!!table.logical.issues?.length:table.managed||table.blockers.length>0} checked={selected.includes(table.name)} onChange={e=>setSelected(current=>e.target.checked?[...current,table.name]:current.filter(n=>n!==table.name))}/><span><strong>{table.schema}.{table.name}</strong><small>{table.columns.length} columns{table.managed?' · Managed by policy':''}</small></span></label>{!policy&&table.policies?.map(p=><button type="button" className={modal.textButton} key={p.id} onClick={()=>void inspect(source,p.id)}>Use {p.name} · all members</button>)}{(policy?table.logical?.issues?.length:table.blockers.length)?<details className={modal.tableDetails}><summary>Why this table needs another recovery workflow</summary><ul>{(policy?table.logical?.issues??[]:table.blockers).map(reason=><li key={reason}>{reason}</li>)}</ul></details>:null}</article>)}</section>}
     {source&&!loading&&!tables.length&&!formError&&<p>No public tables found.</p>}
     <label className={modal.confirm}><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Back up these tables and their supported schema. I understand indexes, grants and advanced dependencies are excluded.</label>
    </>:mode==='restore'?<>
     <div className={styles.restoreSummary}><ShieldCheck size={22}/><div><strong>{chosen?.name}</strong><p>{chosen?.tables.length} tables · {chosen?.rows.toLocaleString()} rows · {chosen?new Date(chosen.createdAt).toLocaleString():''}</p></div></div>
     <label>Destination database<select value={target} onChange={e=>setTarget(e.target.value)}><option value="">Choose recovery destination</option>{restoreTargets.map(d=><option key={d.id} value={d.id}>{d.name}{d.adapter==='pollybase'?' · PollyDB partition':''}</option>)}</select></label>
     {!partitionTarget&&<><label>New recovery schema<input className={styles.input} value={schema} maxLength={63} onChange={e=>setSchema(e.target.value)}/></label><p>Use lowercase letters, numbers and underscores. This schema must not already exist. Every restored table is verified before the recovery copy is published.</p></>}{partitionTarget&&<p>Choose an empty PollyDB partition with enough allocated space. New partition snapshots restore JSON records and custom tables together. Older snapshots contain only their listed tables. Existing records and tables are never overwritten.</p>}
     <label className={modal.confirm}><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>{partitionTarget?'Restore this snapshot into the empty PollyDB partition.':'Restore into this new schema. Application routing and existing tables will remain unchanged.'}</label>
    </>:mode==='delete'?<><p>Permanently delete <strong>{chosen?.name}</strong> from retained backup storage. This removes its recovery artifact and frees a plan slot.</p><label className={modal.confirm}><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I understand this backup cannot be restored after deletion.</label></>:null}
    {formError&&<p className={modal.error} role="alert">{formError}</p>}
   </div></div>
   <footer><button className={base.edit} type="button" disabled={busy} onClick={dismiss}>Cancel</button><button type="button" className={mode==='delete'?styles.danger:base.primary} disabled={busy||!valid} onClick={()=>void submit()}>{busy?'Queuing…':mode==='create'?'Create backup':mode==='restore'?'Restore and verify':'Delete backup'}</button></footer>
  </dialog>
 </div>;
}
