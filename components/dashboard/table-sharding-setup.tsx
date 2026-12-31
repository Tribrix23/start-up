"use client";
import { estimateTransfer, type TransferCapacity } from "@/lib/clusters/transfer-estimate";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";

import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import {X} from '@phosphor-icons/react';
import type {RegisteredDatabase} from '@/lib/clusters/database-overview';
import DatabaseProviderIcon from './database-provider-icon';
import styles from './workspace-policies.module.css';
import ui from './sharding-runtime-panel.module.css';
import layout from './table-sharding-setup.module.css';
import TableChecklist from './table-checklist';
import ActionNotice,{type NoticeAction} from './action-notice';
import RoundedSelect from './rounded-select';

function CompatibilityBadge({status,label}:{status:string;label:string}){
 return <span className={layout.compatibilityBadge} data-status={status}>
  <svg viewBox="0 0 16 16" aria-hidden="true" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
   <path d={status==='checking'?'M8 2 C11 2 14 5 14 8 C14 11 11 14 8 14 M8 14 C5 14 2 11 2 8':status==='ready'?'M2 8 C3 9 5 11 6 12 C7 11 9 9 10 8 M10 8 C11 7 13 5 14 4':'M3 3 C5 5 6 6 8 8 C10 10 11 11 13 13 M13 3 C10 6 6 10 3 13'}/>
  </svg>{label}
 </span>
}

type Table={estimatedRows?:number;estimatedBytes?:number;schema:string;name:string;oid:number;key:string;columns:string[];generatedColumns?:string[];blockers:string[];related?:boolean;family?:number[];linkedTableCount?:number;resume?:{group:string;nodes:string[];copies:number;online?:boolean}};
export type EnrolledShardTable={id:string;table:null|{schema:string;table:string;key:string;colocation?:{group:string}};copies:number;generation:number;movingBuckets:number;retiredBuckets:number;repairingRecords:number;importState?:string;groupState?:string};
export type ShardedTableAllowance={plan:string;limit:number;used:number;remaining:number};

function groupLimit(count:number,allowance:ShardedTableAllowance){
 const {plan,remaining,limit}=allowance;
 const custom=plan.toLowerCase()==='enterprise';
 const action=!limit?'Check your subscription.':custom?'Request a higher table limit.':count>limit?'Upgrade your plan for more table slots.':'Free up slots or upgrade your plan.';
 return {message:`These tables need ${count} slots. Your ${plan} plan has ${remaining} of ${limit} available. ${action}`,showPlans:limit>0&&!custom};
}

type Props={locked?:boolean;tableAllowance?:ShardedTableAllowance;clusterId:string;policyId:string;policyName:string;collectionId?:string;nodes:RegisteredDatabase[];strategy?:string;keyMode?:'auto';policyKey?:string;label?:string;triggerClassName?:string;initialize?:boolean;enrolledTables?:EnrolledShardTable[];onConfigured:(collectionId?:string)=>void};
export default function TableShardingSetup({locked=false,tableAllowance,clusterId,policyId,policyName,collectionId,nodes,onConfigured,strategy='hash',keyMode,policyKey,label='Set up table sharding',triggerClassName='',initialize=false,enrolledTables=[]}:Props){
 const dialog=useRef<HTMLDialogElement>(null);
 useLayoutEffect(()=>{
  const panel=dialog.current;if(!panel)return;
  const content=panel.querySelector('fieldset'),header=panel.querySelector(':scope>header'),actions=panel.querySelector(':scope>form>div:last-child'),body=content?.parentElement;
  if(!content||!header||!actions||!body)return;
  const resize=()=>{
   if(!panel.open)return;
   const padding=getComputedStyle(body),border=getComputedStyle(panel);
   const natural=content.getBoundingClientRect().height+header.getBoundingClientRect().height+actions.getBoundingClientRect().height+parseFloat(padding.paddingTop)+parseFloat(padding.paddingBottom)+parseFloat(border.borderTopWidth)+parseFloat(border.borderBottomWidth);
   panel.style.height=Math.min(Math.ceil(natural),parseFloat(getComputedStyle(panel).maxHeight))+'px';
  };
  const observer=new ResizeObserver(resize);for(const node of [content,header,actions])observer.observe(node);
  const visibility=new MutationObserver(()=>{if(panel.open)resize();else panel.style.removeProperty('height')});visibility.observe(panel,{attributes:true,attributeFilter:['open']});
  window.addEventListener('resize',resize);
  return()=>{observer.disconnect();visibility.disconnect();window.removeEventListener('resize',resize)};
 },[]);
 const copiesHelp=useId();
 const inspection=useRef<AbortController|null>(null);
 useEffect(()=>()=>{inspection.current?.abort();},[clusterId]);
 const [capacity,setCapacity]=useState<TransferCapacity|null>(null);
 const [source,setSource]=useState(''),[tables,setTables]=useState<Table[]>([]),[selected,setSelected]=useState(''),[copies,setCopies]=useState(1),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false);
 const [notice,setNotice]=useState<{message:string;sequence:number;action?:NoticeAction}>({message:'',sequence:0});
 function setError(message:string,action?:NoticeAction){setNotice(previous=>({message,action,sequence:previous.sequence+1}));}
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
 const resume=family?.resume;
 const [maintenanceMinutes,setMaintenanceMinutes]=useState('60');
 const [initialization,setInitialization]=useState<'online'|'snapshot'>('online');
 const online=resume?!!resume.online:initialization==='online';
 const sizing=capacity?estimateTransfer(tables.filter(item=>chosenTables.includes(String(item.oid))),capacity,copies):null;
 const unsupportedOnline=!existing&&online&&tables.some(item=>chosenTables.includes(String(item.oid))&&
  (item.schema!=='public'||!/^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/.test(item.name)));
 const matchesOwners=(transfer:NonNullable<Table['resume']>)=>transfer.nodes.length===nodes.length&&nodes.every(node=>transfer.nodes.includes(node.id));
 const needsReadiness=!!family||!!(existing&&enrolled?.table?.colocation);
 const [dialogOpen,setDialogOpen]=useState(false);
 const showCompatibility=strategy==='hash'&&nodes.length>=2;
 const runReadiness=dialogOpen&&showCompatibility;
 const nodeKey=nodes.map(node=>node.id).sort().join(',');
 const [readinessAttempt,retryReadiness]=useState(0);
 const readinessScope=`${clusterId}:${policyId}:${nodeKey}:${readinessAttempt}`;
 const [readinessResult,setReadinessResult]=useState<{scope:string;error:string;data:null|{ready:boolean;checks:{id:string;name:string;ready:boolean;code?:string;message?:string}[]}}|null>(null);
 const readiness=readinessResult?.scope===readinessScope?readinessResult.data:null;
 const readinessError=readinessResult?.scope===readinessScope?readinessResult.error:'';
 const checking=runReadiness&&readinessResult?.scope!==readinessScope;
 useEffect(()=>{
  if(!runReadiness)return;
  const controller=new AbortController();
  void dashboardFetch(`/api/clusters/${clusterId}/sharding/groups?readiness=1&policyId=${encodeURIComponent(policyId)}&nodes=${encodeURIComponent(nodeKey)}`,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(16000)])})
   .then(async response=>{const data=await response.json();if(!response.ok)throw Error(data.error||'Could not check database readiness.');if(typeof data.ready!=='boolean'||!Array.isArray(data.checks))throw Error('The compatibility check returned an unexpected response. Check again.');if(!controller.signal.aborted)setReadinessResult({scope:readinessScope,data,error:''})})
   .catch(reason=>{if(!controller.signal.aborted)setReadinessResult({scope:readinessScope,data:null,error:(reason as Error).message})});
  return()=>controller.abort();
 },[runReadiness,nodeKey,clusterId,policyId,readinessScope]);
 const readinessBlocked=needsReadiness&&(checking||!readiness?.ready);
 const compatibilityLabel=(id:string)=>{
  if(checking)return 'Checking…';
  const check=readiness?.checks.find(check=>check.id===id);
  return check?.ready?'Ready':check?.code==='ATOMIC_TRANSACTIONS_UNSUPPORTED'?'Not supported':check?.code==='SERVICE_TRANSACTION_SETUP_REQUIRED'?'Service unavailable':'Could not verify';
 };
 const compatibilityBlocker=checking?'Checking related-table compatibility.':readinessError||`Related-table sharding is unavailable${readiness?.checks.some(check=>!check.ready)?` on ${readiness.checks.filter(check=>!check.ready).map(check=>check.id==='control'?'the Pollybase service':check.name).join(', ')}`:''}. See the compatibility check above.`;
 function tableOption(item:Table){
  const base={value:String(item.oid),label:item.schema+'.'+item.name};
  const calculated=item.generatedColumns?.length?`PostgreSQL calculates ${item.generatedColumns.join(', ')} on each shard.`:'';
  if(!item.related){
   const count=item.linkedTableCount;
   if(familyAllowed&&item.blockers.length&&count&&tableAllowance&&count>tableAllowance.remaining){
    const {message,showPlans}=groupLimit(count,tableAllowance);
    return {...base,blockers:[...item.blockers,message+' A higher limit won’t resolve the issue above.'],showPlans};
   }
   return {...base,description:!item.blockers.length?calculated:'',blockers:item.blockers};
  }
  const members=tables.filter(t=>item.family?.includes(t.oid));
  if(members.length<2||members.length!==item.family?.length||members.some(t=>!t.related)){
   return {...base,blockers:['The related table list is incomplete. Refresh the source database.']};
  }
  const linked=members.filter(t=>t.oid!==item.oid).map(t=>t.schema+'.'+t.name);
  const blockers:string[]=[];
  if(!familyAllowed)blockers.push('Choose a new hash policy to shard these tables together.');
  else if(item.resume&&!matchesOwners(item.resume))blockers.push('Use the same databases as the stopped migration.');
  else if(!readiness?.ready)blockers.push(compatibilityBlocker);
  else if(!tableAllowance)blockers.push('Checking your plan limits…');
  else if(members.length>selectionLimit){
   const {message,showPlans}=groupLimit(members.length,tableAllowance);
   blockers.push('Foreign keys are supported. '+message);
   return {...base,description:`Shards together with ${linked.join(', ')}. ${calculated}`,blockers,showPlans};
  }
  return {...base,description:`${item.resume?'Resume migration with':'Shards together with'} ${linked.join(', ')}. ${calculated}`,blockers};
 }
 function toggleTable(value:string){
  setError('');
  const item=tables.find(table=>String(table.oid)===value);
  if(familyAllowed&&item?.related&&item.family){
   const members=item.family.map(String);
   if(tableOption(item).blockers.length>0)return;
   const next=chosenTables.includes(value)?[]:members;
   if(item.resume)setCopies(next.length?item.resume.copies:1);
   setChosenTables(next);setSelected(next[0]??'');setRoutingColumn('');return;
  }
  if(family){setChosenTables([value]);setSelected(value);setRoutingColumn('');return;}
  const next=chosenTables.includes(value)?chosenTables.filter(id=>id!==value):chosenTables.length<selectionLimit?[...chosenTables,value]:chosenTables;
  setChosenTables(next);setSelected(next[0]??'');setRoutingColumn('');
 }
 const latestEnrolled=enrolledTables.find(item=>item.id===enrolled?.id)??enrolled;
 const waiting=!!latestEnrolled&&(!!latestEnrolled.movingBuckets||!!latestEnrolled.retiredBuckets||!!latestEnrolled.repairingRecords||!!latestEnrolled.importState&&latestEnrolled.importState!=='succeeded'||!!latestEnrolled.groupState&&latestEnrolled.groupState!=='active');
 async function inspect(database:string,restore?:Table){
  inspection.current?.abort();const controller=new AbortController();inspection.current=controller;
  setSource(database);setTables([]);setCapacity(null);setSelected('');setChosenTables([]);setStarted(0);setRoutingColumn('');setError('');setLoading(!!database);
  if(!database)return;
  try{
   const response=await dashboardFetch(`/api/clusters/${clusterId}/sharding/sources?sourceId=${encodeURIComponent(database)}&relational=1${nodes.map(node=>"&member="+encodeURIComponent(node.id)).join("")}`,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])});
   const data=await response.json();
   if(!response.ok)throw Error(data.error||'Could not inspect tables.');
   if(controller.signal.aborted)return;
   setTables(data.tables);setCapacity(data.capacity??null);
   if(restore){
    // PostgreSQL object IDs are local to a database. Recheck the table by name.
    const match:Table|undefined=data.tables.find((item:Table)=>item.schema===restore.schema&&item.name===restore.name&&item.key===restore.key);
    if(!match||match.related||match.blockers.length)throw Error('The table changed. Review the available source tables before starting.');
    setSelected(String(match.oid));setChosenTables([String(match.oid)]);
    if(chooseRoutingColumn&&match.columns.includes(routingColumn))setRoutingColumn(routingColumn);
   }
  }
  catch(reason){if(!controller.signal.aborted)setError((reason as Error).message);}
  finally{if(inspection.current===controller)setLoading(false);}
 }
 function open(){setMode(initialize?'':'new');setEnrolled(null);setCopies(1);retryReadiness(attempt=>attempt+1);setDialogOpen(true);void inspect('');dialog.current?.showModal();}
 async function save(){
  if(locked||busy||started||unsupportedOnline||readinessBlocked||addsTable&&atTableLimit||existing&&(!enrolled||waiting)||!existing&&(!table||chosenTables.length>selectionLimit||chooseRoutingColumn&&!table.columns.includes(routingColumn)))return;
  setBusy(true);setError('');
  let completed=0,lastId:string|undefined;
  try{
   if(family&&!existing){
    const selected=tables.filter(item=>chosenTables.includes(String(item.oid)));
    if(!familyAllowed||selected.length!==family.family?.length||selected.some(item=>!family.family!.includes(item.oid)))throw Error('Choose the complete related family by itself. Every table uses one account slot.');
    const response=await dashboardFetch(`/api/clusters/${clusterId}/sharding/groups`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({policyId,resumeGroup:resume?.group,sourceId:source,nodes:nodes.map(node=>node.id),copies,maintenanceWindowMinutes:online||resume?undefined:Number(maintenanceMinutes),confirmMaintenance:!online,confirmOnline:online,tables:selected.map(table=>({schema:table.schema,table:table.name}))}),signal:AbortSignal.timeout(25000)});
    const data=await response.json();if(!response.ok)throw Error(data.error||'Could not start related-table migration.');
    setStarted(selected.length);dialog.current?.close();onConfigured();return;
   }
   const batch=existing?[undefined]:tables.filter(item=>chosenTables.includes(String(item.oid)));
   for(const target of batch){
   const table=target;
   let url=`/api/clusters/${clusterId}/sharding`,method='POST',body:unknown;
   if(existing&&enrolled){url+=`/${enrolled.id}/members`;method='PUT';body={nodes:nodes.map(node=>node.id),copies,generation:enrolled.generation};}
   else if(table){
    const input={source:{sourceId:source,schema:table.schema,table:table.name,key:table.key,...(chooseRoutingColumn?{shardKey:routingColumn}:{}),mode:initialization,relational:true,confirmOnline:online,maintenanceWindowMinutes:online||resume?undefined:Number(maintenanceMinutes),confirmMaintenance:!online}};
    if(collectionId){url+=`/${collectionId}/table`;body={...input,copies};}
    else body={...input,policyId,name:(policyName.replace(/[^a-zA-Z0-9 _-]/g,'').replace(/^[^a-zA-Z0-9]+/,'').trim()+' '+table.name).slice(0,53)+' '+crypto.randomUUID().slice(0,8),nodes:nodes.map(node=>node.id),copies};
   }
   const response=await dashboardFetch(url,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)});
   const data=await response.json();
   if(!response.ok){
    const suggested=nodes.find(node=>node.id===data.suggestedSourceId&&node.id!==source);
    if(suggested&&table&&batch.length===1&&data.error){
     setError(data.error,{label:`Use ${suggested.name} as source`,onClick:()=>void inspect(suggested.id,table)});
     return;
    }
    throw Error(data.error||'Could not initialize sharding.');
   }
   completed++;setStarted(completed);lastId=existing?enrolled?.id:data.id??collectionId;
   }
   dialog.current?.close();onConfigured(lastId);
  }catch(reason){setError(`${completed?`${completed} table(s) started successfully. Remaining tables were not started. Close and refresh before retrying. `:''}${(reason as Error).message}`);if(completed)onConfigured(lastId);}finally{setBusy(false)}
 }
 return <><button type="button" className={`${styles.edit} ${triggerClassName}`} disabled={locked||nodes.length<2||!initialize&&!collectionId&&atTableLimit} onClick={open}>{label}</button>
 <dialog ref={dialog} className={`${styles.dialog} ${ui.tableSetup} ${layout.dialog}`} onClose={()=>{setDialogOpen(false);inspection.current?.abort();inspection.current=null;setLoading(false);}} onCancel={event=>{event.stopPropagation();if(busy)event.preventDefault()}}>
  <ActionNotice title={notice.action?'Switch source database':'Table sharding'} message={dialogOpen?notice.message:''} action={notice.action} sequence={notice.sequence}/>
  <header><div><h2>{initialize?'Initialize sharding':'Shard a PostgreSQL table'}</h2><p>{initialize?'Choose the table to shard across the updated database connections.':'Keep its table name and columns. Distribute rows across this policy’s databases.'}</p></div><button type="button" disabled={busy} aria-label="Close table sharding setup" onClick={()=>dialog.current?.close()}><X size={20}/></button></header>
  <form onSubmit={event=>{event.preventDefault();void save();}}><div className={layout.body}><fieldset disabled={busy||locked}>
   {tableAllowance&&<div className={ui.allowanceSummary}><strong>{tableAllowance.used} / {tableAllowance.limit} sharded tables</strong><span>{tableAllowance.plan} · Account allowance across all clusters</span>{addsTable&&atTableLimit&&<span role="status">Your table limit is reached. Existing tables can still be managed.</span>}</div>}
   {showCompatibility&&<details className={layout.compatibility} aria-label="Related-table compatibility" aria-busy={checking}>
    <summary><strong>Related-table compatibility</strong><CompatibilityBadge status={checking?'checking':readiness?.ready?'ready':'blocked'} label={checking?'Checking…':readiness?.ready?'Ready':'Needs attention'}/></summary>
    <div className={layout.compatibilityHeading}><p>Pollybase checks every connection automatically.</p><button type="button" disabled={busy||checking} onClick={()=>retryReadiness(attempt=>attempt+1)}>{checking?'Checking…':'Check again'}</button></div>
    <ul>{[{id:'control',name:'Pollybase service'},...nodes.map(node=>({id:node.id,name:node.name}))].map(node=>{
     const check=readiness?.checks.find(check=>check.id===node.id),status=checking?'checking':check?.ready?'ready':check?.code==='ATOMIC_TRANSACTIONS_UNSUPPORTED'||check?.code==='SERVICE_TRANSACTION_SETUP_REQUIRED'?'blocked':'unknown';
     return <li key={node.id}><div><strong>{node.name}</strong><CompatibilityBadge status={status} label={compatibilityLabel(node.id)}/></div>{!checking&&!check?.ready&&<p>{check?.message||readinessError||'This connection could not be checked. Check again before starting related-table sharding.'}</p>}</li>
    })}</ul>
    <p className={layout.compatibilitySummary} role="status">{checking?'Checking connections before you choose tables…':readiness?.ready?'All databases support gateway-managed transactions.':readinessError?'Compatibility could not be verified. No migration has started.':'Related tables are unavailable with these connections. Independent tables can still be inspected.'}</p>
   </details>}
   {initialize&&<section className={ui.dialogSection}><span className={ui.sectionLabel}>{nodes.length} connected databases</span><div className={ui.connectionChips}>{nodes.map(node=><span key={node.id}><DatabaseProviderIcon adapter={node.adapter} size={16}/>{node.name}</span>)}</div><label>Table to initialize<select required value={mode} onChange={event=>{const value=event.target.value;setMode(value);const found=enrolledTables.find(item=>item.id===value)??null;setEnrolled(found);setCopies(found?.copies??1);setError('');void inspect('');}}><option value="">Choose a table</option>{enrolledTables.filter(item=>item.table).map(item=><option key={item.id} value={item.id}>{item.table!.schema}.{item.table!.table}</option>)}<option value="new" disabled={atTableLimit}>Add another table{tableAllowance?` · ${tableAllowance.remaining} available`:""}</option></select></label></section>}
   {!existing&&<><label><span id={`${copiesHelp}-source`}>Source database</span><RoundedSelect aria-labelledby={`${copiesHelp}-source`} value={source} disabled={busy||!!started} onChange={event=>void inspect(event.target.value)} renderOption={(value,label)=><span className={layout.databaseOption}><span>{label}</span>{value&&showCompatibility&&<small>{compatibilityLabel(value)} for related tables</small>}</span>}><option value="">Choose a connected database</option>{nodes.map(node=><option key={node.id} value={node.id}>{node.name}</option>)}</RoundedSelect>
    <small>Choose the database with all rows and the constraints you want to keep.</small>
   </label>
   <div className={layout.tableField}>
    <span>Source tables</span>
    <TableChecklist options={tables.map(tableOption)} selected={chosenTables} limit={selectionLimit}
     disabled={busy||!!started||!source||loading||!tables.length}
     placeholder={loading?"Loading tables…":"Choose tables"} onToggle={toggleTable}/>
    <small>{family?`Selected together — ${tables.filter(t=>chosenTables.includes(String(t.oid))).map(t=>t.schema+'.'+t.name).join(', ')}`:chooseRoutingColumn?'Choose one table to configure its routing column.':collectionId?'This collection accepts one source table.':`Choose up to ${selectionLimit} tables based on your remaining account allowance.`}</small>
   </div>
   {chosenTables.length>1&&<p>{family?'The parent and its children share shard owners. Foreign keys, supported checks, and updated_at behavior are preserved. Reassigning a child uses a recoverable gateway transaction.':'Each table uses its own primary key. No column is added or renamed.'}</p>}{table&&chosenTables.length===1&&<><p>Primary key: <code>{table.key}</code>. {keyMode==='auto'&&strategy==='hash'?<>Pollybase automatically uses this key to distribute rows. No column is added or renamed.</>:keyMode!=='auto'?<>This existing policy routes by <code>{policyKey??'id'}</code>.</>:null}</p>{chooseRoutingColumn&&<label>{strategy==='range'?'Numeric routing column':'Date or timestamp routing column'}<select required value={routingColumn} onChange={event=>setRoutingColumn(event.target.value)}><option value="">Choose a column from this table</option>{table.columns.filter(column=>!table.generatedColumns?.includes(column)).map(column=><option key={column} value={column}>{column}</option>)}</select><small>{strategy==='range'?'Requires a NOT NULL integer or numeric column.':'Requires a NOT NULL date or timestamp with timezone column.'} Pollybase verifies the column before starting migration.</small></label>}</>}
   {(family||existing&&enrolled?.table?.colocation)&&<p className={ui.formNote}>Use the Pollybase API for consistent related-table reads. Reads pause during recovery. Direct SQL reads can see an operation while it is completing.</p>}
   {!family&&table?.blockers.length? <p>{table.blockers.join(' ')}</p>:null}</>}
   {(!initialize||!!mode)&&<><label><span id={`${copiesHelp}-label`}>Copies per row</span><RoundedSelect aria-labelledby={`${copiesHelp}-label`} value={copies} disabled={busy||!!resume} onChange={event=>setCopies(Number(event.target.value))}><option value={1}>1 · distribute rows, without a mirror</option><option value={2}>2 · primary and mirror</option>{nodes.length>=3&&<option value={3}>3 · primary and two mirrors</option>}</RoundedSelect></label>
   <p id={copiesHelp} className={ui.copiesDescription} role="status">{copies===1
    ? 'Each row is stored on one database. Rows are distributed across the connected databases, using the least storage. There is no mirror if its database becomes unavailable.'
    : copies===2
    ? 'Each row is stored on two different databases: a primary and one mirror. This adds redundancy and uses approximately twice the row storage.'
    : 'Each row is stored on three different databases: a primary and two mirrors. This adds more redundancy and uses approximately three times the row storage.'}</p>
   {!existing&&!resume&&capacity&&sizing&&<div className={ui.formNote} role="status">
    <strong>Copy estimate · {capacity.plan} · {capacity.tier.replaceAll('_',' ')}</strong>
    {capacity.paused ? <p>Regional transfers are paused. Wait for fresh capacity readings.</p> : <>
     <p>Current limit of {capacity.rowsPerSecond.toLocaleString()} rows/s and {(capacity.bytesPerSecond/1048576).toLocaleString(undefined,{maximumFractionDigits:3})} MiB/s across copies.</p>
     {sizing.seconds!=null ? <p>About {sizing.rows?.toLocaleString()} rows. Allow at least {Math.ceil(sizing.seconds/60).toLocaleString()} min for copying at these limits.</p> :
      <p>PostgreSQL statistics are incomplete. A copy time estimate is unavailable.</p>}
    </>}
    {sizing.retained!=null&&<p>Rough storage estimate of {(sizing.retained/1048576).toLocaleString(undefined,{maximumFractionDigits:1})} MiB for the original, destination rows and history. Check free space on each owner, including indexes, WAL and backups.</p>}
    <p>Based on catalog statistics. Shared load, uneven placement, changes, verification and the final switch can add time.</p>
   </div>}
   {!existing&&!resume&&<label>Initialization<RoundedSelect value={initialization} disabled={busy||!!started} onChange={event=>setInitialization(event.target.value==='snapshot'?'snapshot':'online')}>
    <option value="online">Live · keep using the source</option>
    <option value="snapshot">Maintenance · pause writes</option>
   </RoundedSelect></label>}
   {!existing&&!resume&&!online&&<>
    <label>Maintenance window in minutes<input required type="number" min={1} max={10080} step={1} value={maintenanceMinutes} disabled={busy||!!started} onChange={event=>setMaintenanceMinutes(event.target.value)} /></label>
    <p className={ui.formNote}>Each independent table gets this window. Related tables share one window. Pollybase reserves half the time for verification and recovery when checking capacity. Writes can remain paused beyond the estimate if the copy stalls. Choose online initialization to keep accepting writes.</p>
   </>}
   {unsupportedOnline&&<p role="alert" className={styles.error}>Online initialization requires public tables with names supported by the Table API. Choose Maintenance to continue with this selection.</p>}
   {resume?<div className={ui.formNote}><strong>Resume the stopped migration</strong><p>This policy will resume the saved {online?'online':'maintenance'} migration from its last checkpoint. The original copy count stays in place. Each table uses one account slot. The deleted policy stays stopped.</p></div>:<div className={ui.formNote}><strong>{existing?'Initialize the updated connections':online?'Online initialization':'Maintenance migration'}</strong><p>{existing?enrolled?.table?.colocation?'This updates the entire related family. Gateway access pauses while parents and children are copied, verified, and switched together. Existing API endpoints are preserved.':'The selected table stays available while its rows are copied and verified on the new shard owners. Existing data and its API endpoint are preserved.':online?'Keep using the Table API. While Pollybase copies rows, the original table serves reads and writes. Open the source in Explorer for the full table or preview private copies on each shard. Pollybase applies new changes and switches automatically after verification. Requests may briefly wait or time out. After activation, use the table name without a database ID.':'Starting freezes source writes while rows are copied and verified. Original tables are kept as backups. After activation, send application reads and writes through Pollybase.'}</p>{!existing&&<p>Pollybase creates missing destination tables. For a previously sharded table, Pollybase reuses compatible placement and checks every row. Adding a database can move some rows. Existing rows must match the source by primary key and value. Conflicting or extra rows stop setup. Original tables are kept as backups.</p>}</div>}</>}
   {waiting&&<p role="status" className={ui.formNote}>This table is finishing migration, recovery, or old-copy cleanup. Wait for completion, or choose another source table.</p>}
  </fieldset></div><div className={ui.setupActions}><button type="button" className={styles.edit} disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</button><button className={styles.primary} disabled={locked||busy||!!started||unsupportedOnline||readinessBlocked||addsTable&&atTableLimit||copies>nodes.length||(existing?!enrolled||waiting:!table||chosenTables.length>selectionLimit||chooseRoutingColumn&&!routingColumn)}>{busy?`Starting ${started+1} of ${existing?1:chosenTables.length}…`:resume?'Resume migration':initialize?'Initialize sharding':chosenTables.length>1?`Shard ${chosenTables.length} tables`:'Start table sharding'}</button></div></form>
 </dialog></>;
}
