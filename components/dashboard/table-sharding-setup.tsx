"use client";

import {useEffect,useRef,useState} from 'react';
import {X} from '@phosphor-icons/react';
import type {RegisteredDatabase} from '@/lib/clusters/database-overview';
import DatabaseProviderIcon from './database-provider-icon';
import styles from './workspace-policies.module.css';
import ui from './sharding-runtime-panel.module.css';

type Table={schema:string;name:string;oid:number;key:string;columns:string[];blockers:string[]};
export type EnrolledShardTable={id:string;table:null|{schema:string;table:string;key:string};copies:number;generation:number;movingBuckets:number;retiredBuckets:number;repairingRecords:number;importState?:string};
type Props={clusterId:string;policyId:string;policyName:string;collectionId?:string;nodes:RegisteredDatabase[];label?:string;triggerClassName?:string;initialize?:boolean;enrolledTables?:EnrolledShardTable[];onConfigured:(collectionId?:string)=>void};
export default function TableShardingSetup({clusterId,policyId,policyName,collectionId,nodes,onConfigured,label='Set up table sharding',triggerClassName='',initialize=false,enrolledTables=[]}:Props){
 const dialog=useRef<HTMLDialogElement>(null);
 const inspection=useRef<AbortController|null>(null);
 useEffect(()=>()=>{inspection.current?.abort();},[clusterId]);
 const [source,setSource]=useState(''),[tables,setTables]=useState<Table[]>([]),[selected,setSelected]=useState(''),[copies,setCopies]=useState(1),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const [mode,setMode]=useState('new'),[enrolled,setEnrolled]=useState<EnrolledShardTable|null>(null);
 const table=tables.find(item=>String(item.oid)===selected);
 const existing=initialize&&mode!=='new';
 const latestEnrolled=enrolledTables.find(item=>item.id===enrolled?.id)??enrolled;
 const waiting=!!latestEnrolled&&(!!latestEnrolled.movingBuckets||!!latestEnrolled.retiredBuckets||!!latestEnrolled.repairingRecords||!!latestEnrolled.importState&&latestEnrolled.importState!=='succeeded');
 async function inspect(database:string){
  inspection.current?.abort();const controller=new AbortController();inspection.current=controller;
  setSource(database);setTables([]);setSelected('');setError('');setLoading(!!database);
  if(!database)return;
  try{const response=await fetch(`/api/clusters/${clusterId}/sharding/sources?sourceId=${encodeURIComponent(database)}`,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])});const data=await response.json();if(!response.ok)throw Error(data.error||'Could not inspect tables.');if(!controller.signal.aborted)setTables(data.tables);}
  catch(reason){if(!controller.signal.aborted)setError((reason as Error).message);}
  finally{if(inspection.current===controller)setLoading(false);}
 }
 function open(){setMode(initialize?'':'new');setEnrolled(null);setCopies(1);void inspect('');dialog.current?.showModal();}
 async function save(){
  if(busy||existing&&(!enrolled||waiting)||!existing&&!table)return;
  setBusy(true);setError('');
  try{
   let url=`/api/clusters/${clusterId}/sharding`,method='POST',body:unknown;
   if(existing&&enrolled){url+=`/${enrolled.id}/members`;method='PUT';body={nodes:nodes.map(node=>node.id),copies,generation:enrolled.generation};}
   else if(table){
    const input={source:{sourceId:source,schema:table.schema,table:table.name,key:table.key,mode:'snapshot',relational:true,confirmMaintenance:true}};
    if(collectionId){url+=`/${collectionId}/table`;body={...input,copies};}
    else body={...input,policyId,name:(policyName.replace(/[^a-zA-Z0-9 _-]/g,'').replace(/^[^a-zA-Z0-9]+/,'').trim()+' '+table.name).slice(0,53)+' '+crypto.randomUUID().slice(0,8),nodes:nodes.map(node=>node.id),copies};
   }
   const response=await fetch(url,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)});
   const data=await response.json();if(!response.ok)throw Error(data.error||'Could not initialize sharding.');dialog.current?.close();onConfigured(existing?enrolled?.id:data.id??collectionId);
  }catch(reason){setError((reason as Error).message);}finally{setBusy(false)}
 }
 return <><button type="button" className={`${styles.edit} ${triggerClassName}`} disabled={nodes.length<2} onClick={open}>{label}</button>
 <dialog ref={dialog} className={`${styles.dialog} ${ui.tableSetup}`} onClose={()=>{inspection.current?.abort();inspection.current=null;setLoading(false);}} onCancel={event=>{event.stopPropagation();if(busy)event.preventDefault()}}>
  <header><div><h2>{initialize?'Initialize sharding':'Shard a PostgreSQL table'}</h2><p>{initialize?'Choose the table to shard across the updated database connections.':'Keep its table name and columns. Distribute rows across this policy’s databases.'}</p></div><button type="button" disabled={busy} aria-label="Close table sharding setup" onClick={()=>dialog.current?.close()}><X size={20}/></button></header>
  <form onSubmit={event=>{event.preventDefault();void save();}}><fieldset disabled={busy}>
   {initialize&&<section className={ui.dialogSection}><span className={ui.sectionLabel}>{nodes.length} connected databases</span><div className={ui.connectionChips}>{nodes.map(node=><span key={node.id}><DatabaseProviderIcon adapter={node.adapter} size={16}/>{node.name}</span>)}</div><label>Table to initialize<select required value={mode} onChange={event=>{const value=event.target.value;setMode(value);const found=enrolledTables.find(item=>item.id===value)??null;setEnrolled(found);setCopies(found?.copies??1);setError('');void inspect('');}}><option value="">Choose a table</option>{enrolledTables.filter(item=>item.table).map(item=><option key={item.id} value={item.id}>{item.table!.schema}.{item.table!.table}</option>)}<option value="new">Choose another source table…</option></select></label></section>}
   {!existing&&<><label>Existing table database<select required value={source} onChange={event=>void inspect(event.target.value)}><option value="">Choose a connected database</option>{nodes.map(node=><option key={node.id} value={node.id}>{node.name}</option>)}</select></label>
   <label>Source table<select required disabled={!source||loading||!tables.length} aria-busy={loading} value={selected} onChange={event=>setSelected(event.target.value)}><option value="">{!source?'Choose a database first':loading?'Loading tables…':tables.length?'Choose a table':error?'Tables could not be loaded':'No tables found'}</option>{tables.map(item=><option key={item.oid} value={String(item.oid)} disabled={item.blockers.length>0}>{item.schema}.{item.name}{item.blockers.length?' · requires review':''}</option>)}</select></label>
   {table&&<p>Primary key: <code>{table.key}</code>. Columns: {table.columns.join(', ')}. The shard-key column comes from your Topology policy.</p>}
   {table?.blockers.length? <p>{table.blockers.join(' ')}</p>:null}</>}
   {(!initialize||!!mode)&&<><label>Copies per row<select value={copies} onChange={event=>setCopies(Number(event.target.value))}><option value={1}>1 · distribute rows, without a mirror</option><option value={2}>2 · primary and mirror</option>{nodes.length>=3&&<option value={3}>3 · primary and two mirrors</option>}</select></label>
   <div className={ui.formNote}><strong>{existing?'Initialize the updated connections':'Maintenance migration'}</strong><p>{existing?'The selected table stays available while its rows are copied and verified on the new shard owners. Existing data and its API endpoint are preserved.':'Starting freezes source writes while rows are copied and verified. Original tables are kept as backups. After activation, send application reads and writes through Pollybase.'}</p>{!existing&&<p>Destination tables must be empty and compatible. Supported unique keys are enforced across all shards.</p>}</div></>}
   {waiting&&<p role="status" className={ui.formNote}>This table is finishing migration, recovery, or old-copy cleanup. Wait for completion, or choose another source table.</p>}
   {error&&<p role="alert" className={styles.error}>{error}</p>}
   <div className={ui.setupActions}><button type="button" className={styles.edit} disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</button><button className={styles.primary} disabled={busy||copies>nodes.length||(existing?!enrolled||waiting:!table)}>{busy?'Initializing…':initialize?'Initialize sharding':'Start table sharding'}</button></div>
  </fieldset></form>
 </dialog></>;
}
