"use client";

import {useEffect,useId,useRef,useState} from 'react';
import {X} from '@phosphor-icons/react';
import type {RegisteredDatabase} from '@/lib/clusters/database-overview';
import DatabaseProviderIcon from './database-provider-icon';
import styles from './workspace-policies.module.css';
import ui from './sharding-runtime-panel.module.css';
import layout from './table-sharding-setup.module.css';
import TableChecklist from './table-checklist';

type Table={schema:string;name:string;oid:number;key:string;columns:string[];blockers:string[];related?:boolean;family?:number[]};
export type EnrolledShardTable={id:string;table:null|{schema:string;table:string;key:string;colocation?:{group:string}};copies:number;generation:number;movingBuckets:number;retiredBuckets:number;repairingRecords:number;importState?:string;groupState?:string};
export type ShardedTableAllowance={plan:string;limit:number;used:number;remaining:number};

type Props={tableAllowance?:ShardedTableAllowance;clusterId:string;policyId:string;policyName:string;collectionId?:string;nodes:RegisteredDatabase[];strategy?:string;keyMode?:'auto';policyKey?:string;label?:string;triggerClassName?:string;initialize?:boolean;enrolledTables?:EnrolledShardTable[];onConfigured:(collectionId?:string)=>void};
export default function TableShardingSetup({tableAllowance,clusterId,policyId,policyName,collectionId,nodes,onConfigured,strategy='hash',keyMode,policyKey,label='Set up table sharding',triggerClassName='',initialize=false,enrolledTables=[]}:Props){
 const dialog=useRef<HTMLDialogElement>(null);
 const copiesHelp=useId();
 const inspection=useRef<AbortController|null>(null);
 useEffect(()=>()=>{inspection.current?.abort();},[clusterId]);
 const [source,setSource]=useState(''),[tables,setTables]=useState<Table[]>([]),[selected,setSelected]=useState(''),[copies,setCopies]=useState(1),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const [mode,setMode]=useState('new'),[enrolled,setEnrolled]=useState<EnrolledShardTable|null>(null);
 const [routingColumn,setRoutingColumn]=useState('');
 const [chosenTables,setChosenTables]=useState<string[]>([]),[started,setStarted]=useState(0);
 const chooseRoutingColumn=keyMode==='auto'&&strategy!=='hash';
 const table=tables.find(item=>String(item.oid)===selected);
 const atTableLimit=!tableAllowance||tableAllowance.remaining<=0;
 const addsTable=!collectionId&&(!initialize||mode==='new');
 const existing=initialize&&mode!=='new';
 const selectionLimit=collectionId||chooseRoutingColumn?1:Math.max(0,tableAllowance?.remaining??0);
 const familyAllowed=strategy==='hash'&&!collectionId;
 const family=tables.find(item=>item.related&&chosenTables.includes(String(item.oid)));
 function toggleTable(value:string){
  const item=tables.find(table=>String(table.oid)===value);
  if(familyAllowed&&item?.related&&item.family){
   const members=item.family.map(String);
   if(members.length>selectionLimit)return;
   const next=chosenTables.includes(value)?[]:members;
   setChosenTables(next);setSelected(next[0]??'');setRoutingColumn('');return;
  }
  if(family){setChosenTables([value]);setSelected(value);setRoutingColumn('');return;}
  const next=chosenTables.includes(value)?chosenTables.filter(id=>id!==value):chosenTables.length<selectionLimit?[...chosenTables,value]:chosenTables;
  setChosenTables(next);setSelected(next[0]??'');setRoutingColumn('');
 }
 const latestEnrolled=enrolledTables.find(item=>item.id===enrolled?.id)??enrolled;
 const waiting=!!latestEnrolled&&(!!latestEnrolled.movingBuckets||!!latestEnrolled.retiredBuckets||!!latestEnrolled.repairingRecords||!!latestEnrolled.importState&&latestEnrolled.importState!=='succeeded'||!!latestEnrolled.groupState&&latestEnrolled.groupState!=='active');
 async function inspect(database:string){
  inspection.current?.abort();const controller=new AbortController();inspection.current=controller;
  setSource(database);setTables([]);setSelected('');setChosenTables([]);setStarted(0);setRoutingColumn('');setError('');setLoading(!!database);
  if(!database)return;
  try{const response=await fetch(`/api/clusters/${clusterId}/sharding/sources?sourceId=${encodeURIComponent(database)}&relational=1`,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])});const data=await response.json();if(!response.ok)throw Error(data.error||'Could not inspect tables.');if(!controller.signal.aborted)setTables(data.tables);}
  catch(reason){if(!controller.signal.aborted)setError((reason as Error).message);}
  finally{if(inspection.current===controller)setLoading(false);}
 }
 function open(){setMode(initialize?'':'new');setEnrolled(null);setCopies(1);void inspect('');dialog.current?.showModal();}
 async function save(){
  if(busy||started||addsTable&&atTableLimit||existing&&(!enrolled||waiting)||!existing&&(!table||chosenTables.length>selectionLimit||chooseRoutingColumn&&!table.columns.includes(routingColumn)))return;
  setBusy(true);setError('');
  let completed=0,lastId:string|undefined;
  try{
   if(family&&!existing){
    const selected=tables.filter(item=>chosenTables.includes(String(item.oid)));
    if(!familyAllowed||selected.length!==family.family?.length||selected.some(item=>!family.family!.includes(item.oid)))throw Error('Choose the complete related family by itself. Every table uses one account slot.');
    const response=await fetch(`/api/clusters/${clusterId}/sharding/groups`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({policyId,sourceId:source,nodes:nodes.map(node=>node.id),copies,confirmMaintenance:true,tables:selected.map(table=>({schema:table.schema,table:table.name}))}),signal:AbortSignal.timeout(25000)});
    const data=await response.json();if(!response.ok)throw Error(data.error||'Could not start related-table migration.');
    setStarted(selected.length);dialog.current?.close();onConfigured();return;
   }
   const batch=existing?[undefined]:tables.filter(item=>chosenTables.includes(String(item.oid)));
   for(const target of batch){
   const table=target;
   let url=`/api/clusters/${clusterId}/sharding`,method='POST',body:unknown;
   if(existing&&enrolled){url+=`/${enrolled.id}/members`;method='PUT';body={nodes:nodes.map(node=>node.id),copies,generation:enrolled.generation};}
   else if(table){
    const input={source:{sourceId:source,schema:table.schema,table:table.name,key:table.key,...(chooseRoutingColumn?{shardKey:routingColumn}:{}),mode:'snapshot',relational:true,confirmMaintenance:true}};
    if(collectionId){url+=`/${collectionId}/table`;body={...input,copies};}
    else body={...input,policyId,name:(policyName.replace(/[^a-zA-Z0-9 _-]/g,'').replace(/^[^a-zA-Z0-9]+/,'').trim()+' '+table.name).slice(0,53)+' '+crypto.randomUUID().slice(0,8),nodes:nodes.map(node=>node.id),copies};
   }
   const response=await fetch(url,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)});
   const data=await response.json();if(!response.ok)throw Error(data.error||'Could not initialize sharding.');completed++;setStarted(completed);lastId=existing?enrolled?.id:data.id??collectionId;
   }
   dialog.current?.close();onConfigured(lastId);
  }catch(reason){setError(`${completed?`${completed} table(s) started successfully. Remaining tables were not started. Close and refresh before retrying. `:''}${(reason as Error).message}`);if(completed)onConfigured(lastId);}finally{setBusy(false)}
 }
 return <><button type="button" className={`${styles.edit} ${triggerClassName}`} disabled={nodes.length<2||!initialize&&!collectionId&&atTableLimit} onClick={open}>{label}</button>
 <dialog ref={dialog} className={`${styles.dialog} ${ui.tableSetup} ${layout.dialog}`} onClose={()=>{inspection.current?.abort();inspection.current=null;setLoading(false);}} onCancel={event=>{event.stopPropagation();if(busy)event.preventDefault()}}>
  <header><div><h2>{initialize?'Initialize sharding':'Shard a PostgreSQL table'}</h2><p>{initialize?'Choose the table to shard across the updated database connections.':'Keep its table name and columns. Distribute rows across this policy’s databases.'}</p></div><button type="button" disabled={busy} aria-label="Close table sharding setup" onClick={()=>dialog.current?.close()}><X size={20}/></button></header>
  <form onSubmit={event=>{event.preventDefault();void save();}}><div className={layout.body}><fieldset disabled={busy}>
   {tableAllowance&&<div className={ui.allowanceSummary}><strong>{tableAllowance.used} / {tableAllowance.limit} sharded tables</strong><span>{tableAllowance.plan} · Account allowance across all clusters</span>{addsTable&&atTableLimit&&<span role="status">Your table limit is reached. Existing tables can still be managed.</span>}</div>}
   {initialize&&<section className={ui.dialogSection}><span className={ui.sectionLabel}>{nodes.length} connected databases</span><div className={ui.connectionChips}>{nodes.map(node=><span key={node.id}><DatabaseProviderIcon adapter={node.adapter} size={16}/>{node.name}</span>)}</div><label>Table to initialize<select required value={mode} onChange={event=>{const value=event.target.value;setMode(value);const found=enrolledTables.find(item=>item.id===value)??null;setEnrolled(found);setCopies(found?.copies??1);setError('');void inspect('');}}><option value="">Choose a table</option>{enrolledTables.filter(item=>item.table).map(item=><option key={item.id} value={item.id}>{item.table!.schema}.{item.table!.table}</option>)}<option value="new" disabled={atTableLimit}>Add another table{tableAllowance?` · ${tableAllowance.remaining} available`:""}</option></select></label></section>}
   {!existing&&<><label>Existing table database<select required value={source} onChange={event=>void inspect(event.target.value)}><option value="">Choose a connected database</option>{nodes.map(node=><option key={node.id} value={node.id}>{node.name}</option>)}</select></label>
   <div className={layout.tableField}><span>Source tables</span><TableChecklist options={tables.map(item=>({value:String(item.oid),label:item.schema+"."+item.name+(familyAllowed&&item.related?' · related family':''),blockers:familyAllowed&&item.related?((item.family?.length??0)>selectionLimit?[`This related family requires ${item.family?.length} table slots; ${selectionLimit} available.`]:[]):item.blockers}))} selected={chosenTables} limit={selectionLimit} disabled={busy||!!started||!source||loading||!tables.length} placeholder={loading?"Loading tables…":"Choose tables"} onToggle={toggleTable}/><small>{family?'Selecting a related table includes its complete family. Every logical table uses one account slot.':chooseRoutingColumn?'Choose one table to configure its routing column.':collectionId?'This collection accepts one source table.':`Choose up to ${selectionLimit} tables based on your remaining account allowance.`}</small></div>
   {chosenTables.length>1&&<p>{family?'The parent and its children share shard owners. Foreign keys, supported checks, and updated_at behavior are preserved. Reassigning a child moves it with an atomic transaction.':'Each table uses its own primary key. No column is added or renamed.'}</p>}{table&&chosenTables.length===1&&<><p>Primary key: <code>{table.key}</code>. {keyMode==='auto'&&strategy==='hash'?<>Pollybase automatically uses this key to distribute rows. No column is added or renamed.</>:keyMode!=='auto'?<>This existing policy routes by <code>{policyKey??'id'}</code>.</>:null}</p>{chooseRoutingColumn&&<label>{strategy==='range'?'Numeric routing column':'Date or timestamp routing column'}<select required value={routingColumn} onChange={event=>setRoutingColumn(event.target.value)}><option value="">Choose a column from this table</option>{table.columns.map(column=><option key={column} value={column}>{column}</option>)}</select><small>{strategy==='range'?'Requires a NOT NULL integer or numeric column.':'Requires a NOT NULL date or timestamp with timezone column.'} Pollybase verifies the column before starting migration.</small></label>}</>}
   {!family&&table?.blockers.length? <p>{table.blockers.join(' ')}</p>:null}</>}
   {(!initialize||!!mode)&&<><label>Copies per row<select aria-describedby={copiesHelp} value={copies} onChange={event=>setCopies(Number(event.target.value))}><option value={1}>1 · distribute rows, without a mirror</option><option value={2}>2 · primary and mirror</option>{nodes.length>=3&&<option value={3}>3 · primary and two mirrors</option>}</select></label>
   <p id={copiesHelp} className={ui.copiesDescription} role="status">{copies===1
    ? 'Each row is stored on one database. Rows are distributed across the connected databases, using the least storage. There is no mirror if its database becomes unavailable.'
    : copies===2
    ? 'Each row is stored on two different databases: a primary and one mirror. This adds redundancy and uses approximately twice the row storage.'
    : 'Each row is stored on three different databases: a primary and two mirrors. This adds more redundancy and uses approximately three times the row storage.'}</p>
   <div className={ui.formNote}><strong>{existing?'Initialize the updated connections':'Maintenance migration'}</strong><p>{existing?enrolled?.table?.colocation?'This updates the entire related family. Gateway access pauses while parents and children are copied, verified, and switched together. Existing API endpoints are preserved.':'The selected table stays available while its rows are copied and verified on the new shard owners. Existing data and its API endpoint are preserved.':'Starting freezes source writes while rows are copied and verified. Original tables are kept as backups. After activation, send application reads and writes through Pollybase.'}</p>{!existing&&<p>Destination tables must be empty and compatible. Supported unique keys are enforced across all shards.</p>}</div></>}
   {waiting&&<p role="status" className={ui.formNote}>This table is finishing migration, recovery, or old-copy cleanup. Wait for completion, or choose another source table.</p>}
   {error&&<p role="alert" className={styles.error}>{error}</p>}
  </fieldset></div><div className={ui.setupActions}><button type="button" className={styles.edit} disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</button><button className={styles.primary} disabled={busy||!!started||addsTable&&atTableLimit||copies>nodes.length||(existing?!enrolled||waiting:!table||chosenTables.length>selectionLimit||chooseRoutingColumn&&!routingColumn)}>{busy?`Starting ${started+1} of ${existing?1:chosenTables.length}…`:initialize?'Initialize sharding':chosenTables.length>1?`Shard ${chosenTables.length} tables`:'Start table sharding'}</button></div></form>
 </dialog></>;
}
