"use client";

import {useEffect,useRef,useState} from 'react';
import {X} from '@phosphor-icons/react';
import type {RegisteredDatabase} from '@/lib/clusters/database-overview';
import styles from './workspace-policies.module.css';
import ui from './sharding-runtime-panel.module.css';

type Table={schema:string;name:string;oid:number;key:string;columns:string[];blockers:string[]};
export default function TableShardingSetup({clusterId,policyId,policyName,collectionId,nodes,onConfigured,label='Set up table sharding'}:{clusterId:string;policyId:string;policyName:string;collectionId?:string;nodes:RegisteredDatabase[];label?:string;onConfigured:(collectionId?:string)=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const inspection=useRef<AbortController|null>(null);
 useEffect(()=>()=>{inspection.current?.abort();},[clusterId]);
 const [source,setSource]=useState(''),[tables,setTables]=useState<Table[]>([]),[selected,setSelected]=useState(''),[copies,setCopies]=useState(1),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const table=tables.find(item=>String(item.oid)===selected);
 async function inspect(database:string){
  inspection.current?.abort();const controller=new AbortController();inspection.current=controller;
  setSource(database);setTables([]);setSelected('');setError('');setLoading(!!database);
  if(!database)return;
  try{const response=await fetch(`/api/clusters/${clusterId}/sharding/sources?sourceId=${encodeURIComponent(database)}`,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])});const data=await response.json();if(!response.ok)throw Error(data.error||'Could not inspect tables.');if(!controller.signal.aborted)setTables(data.tables);}
  catch(reason){if(!controller.signal.aborted)setError((reason as Error).message);}
  finally{if(inspection.current===controller)setLoading(false);}
 }
 async function save(){if(busy||!table)return;setBusy(true);setError('');try{
  const input={source:{sourceId:source,schema:table.schema,table:table.name,key:table.key,mode:'snapshot',relational:true,confirmMaintenance:true}};
  const response=await fetch(`/api/clusters/${clusterId}/sharding${collectionId?`/${collectionId}/table`:''}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(collectionId?{...input,copies}:{...input,policyId,name:(policyName.replace(/[^a-zA-Z0-9 _-]/g,'').replace(/^[^a-zA-Z0-9]+/,'').trim()+' '+table.name).slice(0,53)+' '+crypto.randomUUID().slice(0,8),nodes:nodes.map(node=>node.id),copies}),signal:AbortSignal.timeout(25000)});
  const data=await response.json();if(!response.ok)throw Error(data.error||'Could not queue table sharding.');dialog.current?.close();onConfigured(data.id??collectionId);
 }catch(reason){setError((reason as Error).message);}finally{setBusy(false)}}
 return <><button type="button" className={styles.edit} disabled={nodes.length<2} onClick={()=>{void inspect('');dialog.current?.showModal();}}>{label}</button>
 <dialog ref={dialog} className={`${styles.dialog} ${ui.tableSetup}`} onClose={()=>{inspection.current?.abort();inspection.current=null;setLoading(false);}} onCancel={event=>{event.stopPropagation();if(busy)event.preventDefault()}}><header><div><h2>Shard a PostgreSQL table</h2><p>Keep its table name and columns. Distribute rows across this policy’s databases.</p></div><button type="button" disabled={busy} aria-label="Close table sharding setup" onClick={()=>dialog.current?.close()}><X size={20}/></button></header>
 <form onSubmit={event=>{event.preventDefault();void save();}}><fieldset disabled={busy}>
 <label>Existing table database<select required value={source} onChange={event=>void inspect(event.target.value)}><option value="">Choose a connected database</option>{nodes.map(node=><option key={node.id} value={node.id}>{node.name}</option>)}</select></label>
 <label>Table<select required disabled={!source||loading||!tables.length} aria-busy={loading} value={selected} onChange={event=>setSelected(event.target.value)}><option value="">{!source?'Choose a database first':loading?'Loading tables…':tables.length?'Choose a table':error?'Tables could not be loaded':'No tables found'}</option>{tables.map(item=><option key={item.oid} value={String(item.oid)} disabled={item.blockers.length>0}>{item.schema}.{item.name}{item.blockers.length?' · requires review':''}</option>)}</select></label>
 {table&&<p>Primary key: <code>{table.key}</code>. Columns: {table.columns.join(', ')}. The shard-key column comes from your Topology policy.</p>}
 {tables.filter(item=>item.blockers.length).map(item=><p key={item.oid}>{item.schema}.{item.name}: {item.blockers.join(' ')}</p>)}
 <label>Copies per row<select value={copies} onChange={event=>setCopies(Number(event.target.value))}><option value={1}>1 · distribute rows, without a mirror</option><option value={2}>2 · primary and mirror</option>{nodes.length>=3&&<option value={3}>3 · primary and two mirrors</option>}</select></label>
 <div className={ui.formNote}><strong>Maintenance migration</strong><p>Starting freezes source writes while rows are copied and verified. Original tables are kept as backups. After activation, send application reads and writes through Pollybase.</p><p>Destination tables must be empty and compatible. Supported unique keys are enforced across all shards.</p></div>
 {error&&<p role="alert" className={styles.error}>{error}</p>}
 <div className={styles.actions}><button type="button" className={styles.edit} disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</button><button className={styles.primary} disabled={busy||!table}>{busy?'Queuing migration…':'Start table sharding'}</button></div>
 </fieldset></form></dialog></>;
}
