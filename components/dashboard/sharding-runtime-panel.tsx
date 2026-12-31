"use client";
import {watchPolicies} from "@/lib/clusters/policy-polling";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";
import { useEffect, useId, useRef, useState } from 'react';
import {copyRateMeter} from '@/lib/clusters/copy-rate';
import type { RegisteredDatabase } from '@/lib/clusters/database-overview';
import { shardPolicyWorking } from '@/lib/clusters/topology';
import {toast} from "@/lib/notifications/toast";
import { CheckCircle, Database, X } from '@phosphor-icons/react';
import { PolicyRuntimeSkeleton } from './policy-skeleton';
import DatabaseProviderIcon from './database-provider-icon';
import TableShardingSetup,{type ShardedTableAllowance} from './table-sharding-setup';
import MigrationProgress,{type MigrationSnapshot} from './migration-progress';
import styles from './workspace-policies.module.css';
import ui from './sharding-runtime-panel.module.css';

type ImportTable={schema:string;name:string;oid:number;key:string;columns:string[];blockers:string[]};
type ImportStatus=MigrationSnapshot&{copiedBytes?:number;copyRowsPerSecond?:number|null;copyBytesPerSecond?:number|null;catchupSeconds?:number|null;replayStale?:boolean;pendingKeys?:number|null;oldestPendingAt?:string|null;netDrainPerSecond?:number|null;backlogTruncated?:boolean;replaySampleAt?:string|null;state:string;imported:number;message:string;schema:string;table:string;mode?:string;phase?:string;captureReady?:boolean;currentOwner?:string;snapshotComplete?:boolean;cutoverRequested?:boolean};
type StoredMember={id:string;name:string;adapter:string;routedRecords:number;table:string;targetTable?:string;status:string;storage:null|{database:string;records:number;versions:number;samples:{key:string;version:string;bucket:number;document:Record<string,unknown>}[]}};
type Placement={collectionId:string;checkedAt:string;table:string;members:StoredMember[]};
type Runtime = {import?:ImportStatus|null;groupId?:string;groupProgress?:ImportStatus|null;table:null|{schema:string;table:string;key:string;online?:boolean;reusingPlacement?:boolean;colocation?:{group:string}};groupState?:string;groupError?:string;id:string;policyId:string;name:string;copies:number;generation:number;records:number;movingBuckets:number;repairingRecords:number;totalBuckets:number;retiredBuckets:number;failedBuckets:number;nodes:string[];rebalanceTotal?:number;rebalanceEtaSeconds?:number|null;publicCleanupBuckets?:number;cleanupEtaSeconds?:number|null;plannedNodes?:string[];importState?:string};
export type ShardingRuntimeState = 'none' | 'importing' | 'needs-review' | 'rebalancing' | 'ready' | 'table-ready';
function runtimeState(runtime: Runtime | null, imported: ImportStatus | null): ShardingRuntimeState {
 if(!runtime)return 'none';
 if(runtime.groupError)return 'needs-review';
 if(runtime.groupState&&runtime.groupState!=='active')return runtime.groupError?'needs-review':runtime.groupState==='queued'||runtime.groupState==='migrating'?'importing':'rebalancing';
 if(imported && ['failed','needs_review'].includes(imported.state))return 'needs-review';
 if(imported && imported.state!=='succeeded')return 'importing';
 if(runtime.failedBuckets)return 'needs-review';
 return runtime.movingBuckets||runtime.repairingRecords||runtime.publicCleanupBuckets?'rebalancing':runtime.table?'table-ready':'ready';
}
function activeCopy(options:Runtime[], selected:Runtime|null){
 if(!selected?.groupId||selected.groupError||selected.groupState!=='migrating')return null;
 const copy=selected.groupProgress;
 if(copy?.state!=='running'||copy.phase!=='copying')return null;
 return options.find(item=>item.groupId===selected.groupId&&item.table?.schema===copy.schema&&item.table.table===copy.table)??null;
}
function runtimeProgress(runtime:Runtime|null, imported:ImportStatus|null):MigrationSnapshot|null{
 if(runtime?.groupState&&runtime.groupState!=='active'){
  // The policy badge may follow another member. This panel always describes
  // its own table, including the first render after a tab change.
  const group=runtime.groupProgress;
  const importing=runtime.groupState==='queued'||runtime.groupState==='migrating';
  const current=importing
   ? imported??(group&&group.table===runtime.table?.table&&group.schema===runtime.table.schema?group:null)
   : group;
  const phase=current?.phase??(runtime.groupState==='migrating'?'preparing':runtime.groupState==='copying'?'rebalancing':runtime.groupState);
  return {id:current?.id??runtime.id,state:runtime.groupError?'needs_review':current?.state??'running',
   reusingPlacement:runtime.table?.reusingPlacement,retryAt:current?.retryAt,retryCount:current?.retryCount,
   schema:current?.schema??runtime.table?.schema??'',table:current?.table??runtime.table?.table??runtime.name,
   phase,imported:current?.imported??(phase==='rebalancing'?Math.max(0,(runtime.rebalanceTotal||256)-runtime.movingBuckets):runtime.records),
   totalRows:current?.totalRows??(phase==='rebalancing'?runtime.rebalanceTotal||256:null),
   etaSeconds:current?.etaSeconds??(phase==='rebalancing'?runtime.rebalanceEtaSeconds:null),
   message:runtime.groupError?runtime.groupError+'. Retrying automatically.':current?.retryAt||current?.state==='failed'||current?.state==='needs_review'?current.message:runtime.table?.online&&['queued','migrating'].includes(runtime.groupState)?'The family switches together after verification.':'Application access resumes after all related tables are verified.'};
 }
 // A dirty publication during import is part of copying, not a separate recovery.
 if(imported&&imported.state!=='succeeded')return {...imported,reusingPlacement:runtime?.table?.reusingPlacement};
 if(runtime?.movingBuckets||runtime?.failedBuckets)return {id:`rebalance:${runtime.id}:${runtime.generation}`,state:runtime.failedBuckets?'needs_review':'running',schema:runtime.table?.schema??'',table:runtime.table?.table??runtime.name,phase:'rebalancing',imported:(runtime.rebalanceTotal||runtime.totalBuckets||256)-runtime.movingBuckets,totalRows:runtime.rebalanceTotal||runtime.totalBuckets||256,etaSeconds:runtime.rebalanceEtaSeconds,message:runtime.failedBuckets?'Some shard transfers need attention. Retrying automatically; current owners continue serving reads.':'Copying and verifying rows on the new shard owners.'};
 if(runtime?.publicCleanupBuckets)return {id:`cleanup:${runtime.id}:${runtime.generation}`,state:'running',schema:runtime.table?.schema??'',table:runtime.table?.table??runtime.name,phase:'cleaning',imported:runtime.retiredBuckets-runtime.publicCleanupBuckets,totalRows:runtime.retiredBuckets,etaSeconds:runtime.cleanupEtaSeconds,message:'Removing retired rows from public tables. Verified new shard owners continue serving requests; private history is retained for in-flight reads.'};
 if(runtime?.repairingRecords)return {id:`repair:${runtime.id}:${runtime.generation}`,state:'running',schema:runtime.table?.schema??'',table:runtime.table?.table??runtime.name,phase:'repairing',imported:Math.max(0,runtime.records-runtime.repairingRecords),totalRows:runtime.records,message:'Restoring missing public rows from verified history on your connected databases.'};
 return imported;
}
export default function ShardingRuntimePanel({clusterId,policyId,policyName,policyNodes,strategy,keyMode,policyKey,databases,onStatus}:{clusterId:string;policyId:string;policyName:string;policyNodes:string[];strategy:string;keyMode?:'auto';policyKey?:string;databases:RegisteredDatabase[];onStatus:(policy:string,state:ShardingRuntimeState,progress?:MigrationSnapshot|null)=>void}) {
 const membershipFormId=useId();
 const [tableAllowance,setTableAllowance]=useState<ShardedTableAllowance>();
 const [collections,setCollections]=useState<Runtime[]>([]);
 const [selectedCollection,setSelectedCollection]=useState('');
 const [runtime,setRuntime]=useState<Runtime|null>(null);
 const [refresh,setRefresh]=useState(0);
 const [loaded,setLoaded]=useState(false);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const [editing,setEditing]=useState(false);
 const [chosen,setChosen]=useState<string[]>([]);
 const [copies,setCopies]=useState(2);
 const [name,setName]=useState('');
 const [source,setSource]=useState('');
 const [importMode,setImportMode]=useState('online');
 const [confirmOnline,setConfirmOnline]=useState(false);
 const [trafficConfirmed,setTrafficConfirmed]=useState(false);
 const [sourceTables,setSourceTables]=useState<ImportTable[]>([]);
 const [sourceTable,setSourceTable]=useState('');
 const [measurement,setMeasurement]=useState<MigrationSnapshot["measurement"]>();
 const [importStatus,setImportStatus]=useState<ImportStatus|null>(null);
 const [loadingSource,setLoadingSource]=useState(false);
 const mutation=useRef(0);
 const editor=useRef<HTMLDialogElement>(null),inspector=useRef<HTMLDialogElement>(null);
 const [loadedPlacement,setPlacement]=useState<Placement|null>(null),[checkingStorage,setCheckingStorage]=useState(false),[storageError,setStorageError]=useState(''),[inspected,setInspected]=useState<StoredMember|null>(null);
 const placement=loadedPlacement?.collectionId===runtime?.id?loadedPlacement:null;
 const [storageRefresh,setStorageRefresh]=useState(0);
 function selectTable(id:string){
  setMeasurement(undefined);setSelectedCollection(id);setRuntime(collections.find(item=>item.id===id)??null);setImportStatus(null);setPlacement(null);setInspected(null);
 }
 const selectedSource=sourceTables.find(table=>String(table.oid)===sourceTable);
 const postgres=databases.filter(node=>node.adapter!=='mongo');
 const storageOptions=postgres.filter(node=>policyNodes.includes(node.id));
 const managedPolicy=storageOptions.some(node=>node.adapter==='pollybase'&&node.pollydbIsolation!=='ready');
 const setupIssue=managedPolicy?'This plan includes PollyDB storage that is not isolated yet. Finish provisioning or migrate the legacy partition before activating sharding.':!['hash','range','time'].includes(strategy)?'Choose a supported partition strategy in Topology.':policyNodes.some(id=>!postgres.some(node=>node.id===id))?'Live API sharding requires PostgreSQL databases at both ends of this policy.':'';
 useEffect(()=>{
  const controller=new AbortController();
  const meter=copyRateMeter();
  let lastAutomaticId='';
  let sequence=0;
  const unsubscribe=watchPolicies<{collections:Runtime[];tableAllowance:ShardedTableAllowance}>('/api/clusters/'+clusterId+'/sharding', async data=>{
   if(mutation.current%2)return;
   const revision=mutation.current;
   const request=++sequence;
   try{
    const options:Runtime[]=data.collections.filter((item:Runtime)=>item.policyId===policyId);
    const pinned=options.find(item=>item.id===selectedCollection);
    const initial=pinned??options.find(item=>item.id===lastAutomaticId)??options[0]??null;
    const copying=activeCopy(options,initial);
    const found=pinned??copying??initial;
    lastAutomaticId=found?.id??'';
    let imported:ImportStatus|null=found?.import??null;
    if(found&&found.import===undefined){const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(20000)]); const state=await dashboardFetch(`/api/clusters/${clusterId}/sharding/${found.id}/import`,{cache:'no-store',signal});if(!state.ok)throw Error('Could not load collection import status.');imported=(await state.json()).import;}
    if(!controller.signal.aborted&&revision===mutation.current&&sequence===request){setTableAllowance(data.tableAllowance);setCollections(options);setImportStatus(imported);setRuntime(found);
     const snapshot=runtimeProgress(found,imported);
     const key=snapshot?.state==='running'&&snapshot.phase==='copying'?JSON.stringify([found?.id,snapshot.id,snapshot.schema,snapshot.table,snapshot.retryCount]):'';
     const reading=meter(key,snapshot?.imported??0,performance.now());
     setMeasurement(reading);
     const badge=copying&&copying!==found
      ?runtimeProgress(copying,copying.groupProgress??null)
      :snapshot&&{...snapshot,measurement:reading};
     onStatus(policyId,runtimeState(found,imported),badge);
     setLoaded(true);setError('');}
   }catch(reason){if(!controller.signal.aborted&&revision===mutation.current&&sequence===request)setError((reason as Error).message);}
  },reason=>{sequence++;setError(reason.message)},refresh>0);
  return()=>{controller.abort();unsubscribe()};
 },[clusterId,policyId,onStatus,refresh,selectedCollection]);
 async function inspectSource(){setLoadingSource(true);setError('');setSourceTable('');try{const response=await dashboardFetch(`/api/clusters/${clusterId}/sharding/sources?sourceId=${encodeURIComponent(source)}`,{cache:'no-store',signal:AbortSignal.timeout(20000)});const result=await response.json();if(!response.ok)throw Error(result.error||'Could not inspect source tables.');setSourceTables(result.tables);}catch(reason){setError((reason as Error).message);}finally{setLoadingSource(false);}}
 const policyWorking=collections.some(shardPolicyWorking)||!!importStatus&&!['succeeded','failed','needs_review'].includes(importStatus.state);
 function configure(){if(policyWorking)return;setChosen(runtime?.nodes??storageOptions.map(node=>node.id));setSource('');setSourceTable('');setSourceTables([]);setConfirmOnline(false);setCopies(runtime?.copies??2);setName(runtime?.name??policyName.replace(/[^a-zA-Z0-9 _-]/g,'').replace(/^[^a-zA-Z0-9]+/,'').trim().slice(0,63));setEditing(true);setError('');editor.current?.showModal();}
 async function save(){
  if(chosen.some(id=>!policyNodes.includes(id))||!runtime&&!!source&&!policyNodes.includes(source)){setError('Use databases connected to this policy in Topology.');return;}
  if(policyWorking||busy||mutation.current%2)return;mutation.current++;setBusy(true);setError('');
  try{
   const response=await dashboardFetch(`/api/clusters/${clusterId}/sharding${runtime?`/${runtime.id}/members`:''}`,{method:runtime?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(runtime?{nodes:chosen,copies,generation:runtime.generation}:{policyId,name,nodes:chosen,copies,...(selectedSource?{source:{sourceId:source,schema:selectedSource.schema,table:selectedSource.name,key:selectedSource.key,mode:importMode,confirmOnline:importMode==='online'&&confirmOnline}}:{})}),signal:AbortSignal.timeout(20000)});
   const data=await response.json();if(!response.ok)throw Error(data.error||'Could not configure sharding.');if(data.importQueued&&selectedSource)setImportStatus({state:'queued',imported:0,mode:importMode,phase:'queued',captureReady:false,currentOwner:'source',message:importMode==='online'?'Preparing online capture. Wait until capture is active before directing application traffic here.':'Waiting for the snapshot import worker. Partial data is not queryable.',schema:selectedSource.schema,table:selectedSource.name});
   const status=await dashboardFetch(`/api/clusters/${clusterId}/sharding`,{cache:'no-store'});if(!status.ok)throw Error('Configuration was submitted. Reload to check runtime status.');const result=await status.json();const found=result.collections.find((item:Runtime)=>item.id===runtime?.id)??result.collections.find((item:Runtime)=>item.policyId===policyId)??null;setRuntime(found);onStatus(policyId,runtimeState(found,importStatus),runtimeProgress(found,importStatus));setRefresh(value=>value+1);setEditing(false);editor.current?.close();setPlacement(null);
  }catch(reason){setError((reason as Error).message);}finally{mutation.current++;setBusy(false);}
 }
 async function requestCutover(){
  if(!runtime||busy||!trafficConfirmed)return;mutation.current++;setBusy(true);setError('');
  try{const response=await dashboardFetch(`/api/clusters/${clusterId}/sharding/${runtime.id}/import/cutover`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmTraffic:true}),signal:AbortSignal.timeout(20000)});const data=await response.json();if(!response.ok)throw Error(data.error||'Could not request cutover.');setImportStatus(current=>current&&({...current,cutoverRequested:true,message:'Cutover confirmed. The worker will drain remaining changes, fence source writes, and switch routing.'}));}catch(reason){setError((reason as Error).message);}finally{mutation.current++;setBusy(false);}
 }
 useEffect(()=>{
  if(!runtime?.id||!storageRefresh)return;
  const collectionId=runtime.id,controller=new AbortController();let running=false;
  async function update(){
   if(running||controller.signal.aborted||document.hidden||!navigator.onLine)return;
   running=true;setCheckingStorage(true);
   try{
    const response=await dashboardFetch(`/api/clusters/${clusterId}/sharding/${collectionId}/placement`,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])});
    const data=await response.json();if(!response.ok)throw Error(data.error||'Could not inspect shard storage.');
    if(!controller.signal.aborted){setPlacement({...data,collectionId});setStorageError('');setInspected(current=>current?(data as Placement).members.find(member=>member.id===current.id)??null:null);}
   }catch(reason){if(!controller.signal.aborted)setStorageError(`${(reason as Error).message} Refresh counts to retry.`);}finally{running=false;if(!controller.signal.aborted)setCheckingStorage(false);}
  }
  void update();
  return()=>controller.abort();
 },[clusterId,runtime?.id,runtime?.generation,importStatus?.state,storageRefresh]);
 const migrating=runtime?.groupState==='migrating'||runtime?.groupState==='queued'||!!importStatus&&importStatus.state!=='succeeded';
 const currentProgress=runtimeProgress(runtime,importStatus);
 const progress=currentProgress&&{...currentProgress,measurement};
 const initializingOnline=migrating&&runtime?.table?.online;
 const onlineStatus=runtime?.groupError?runtime.groupError+' Retrying automatically.':progress?.phase==='activating'?'Switching to verified shards. Requests can wait or time out until activation finishes.':runtime?.table?.reusingPlacement?'The source stays live while Pollybase checks retained rows and updates shard assignments for the selected databases.':'Reads and writes use the original table while Pollybase prepares private copies.';
 const rebalancing=!!runtime?.movingBuckets;
 const uninitializedDatabases=runtime?storageOptions.filter(node=>!(runtime.plannedNodes??runtime.nodes).includes(node.id)):[];
 const needsInitialization=uninitializedDatabases.length>0;
 const noticeToaster=`policy-connections-${clusterId}`;
 const noticeId=`${noticeToaster}-${policyId}`;
 const noticeSignature=needsInitialization?`${runtime?.id}:${uninitializedDatabases.map(node=>node.id).sort().join(',')}`:'';
 const noticeNames=uninitializedDatabases.map(node=>node.name).join(', ');
 const notifiedConnections=useRef(new Set<string>());
 useEffect(()=>{
  if(!noticeSignature){toast.dismiss(noticeId);return;}
  if(notifiedConnections.current.has(noticeSignature))return;
  // Defer emission so a Strict Mode effect probe can cancel it without
  // consuming the notification. Repeated polls do not restart its lifetime.
  const timer=setTimeout(()=>{
   notifiedConnections.current.add(noticeSignature);
   toast('Initialize the updated connections',{id:noticeId,toasterId:noticeToaster,duration:4500,description:`${noticeNames}: choose a table before starting sharding on the new connections.`});
  },0);
  return()=>clearTimeout(timer);
 },[noticeSignature,noticeNames,noticeId,noticeToaster]);
 const canEnrollTable=!runtime||!runtime.table&&runtime.records===0&&!importStatus;
 if(!loaded&&!error)return <PolicyRuntimeSkeleton/>;
 return <div className={styles.runtime}>
  <div className={ui.runtimeHeader}><div><span className={ui.eyebrow}>{runtime?.table?'TABLE SHARDING':runtime?'LEGACY DOCUMENT COLLECTION':'TABLE SHARDING'}</span><h3>{needsInitialization?'Set up table sharding':runtime?.table?`${runtime.table.schema}.${runtime.table.table}`:runtime?.name??'Set up table sharding'}</h3><p>{!loaded?'Loading collection…':needsInitialization?`Choose a table for ${uninitializedDatabases.map(node=>node.name).join(', ')}. Existing shards keep serving requests.`:initializingOnline?onlineStatus:migrating?'Application access starts after verification.':runtime?'Requests route through Pollybase to the current shard owners.':managedPolicy?'Waiting for isolated PollyDB storage.':'Select a real table to distribute across the connected databases.'}</p></div>{loaded&&!managedPolicy&&(needsInitialization?<TableShardingSetup locked={policyWorking} tableAllowance={tableAllowance} initialize label="Set up table sharding" clusterId={clusterId} policyId={policyId} policyName={policyName} strategy={strategy} keyMode={keyMode} policyKey={policyKey} nodes={storageOptions} enrolledTables={collections} onConfigured={id=>{setSelectedCollection(id??'');setRefresh(value=>value+1);}}/>:canEnrollTable?<TableShardingSetup locked={policyWorking} tableAllowance={tableAllowance} clusterId={clusterId} policyId={policyId} policyName={policyName} strategy={strategy} keyMode={keyMode} policyKey={policyKey} collectionId={runtime?.id} nodes={postgres.filter(node=>policyNodes.includes(node.id)&&(!runtime||runtime.nodes.includes(node.id)))} onConfigured={id=>{setSelectedCollection(id??'');setRefresh(value=>value+1);}}/>:<button type="button" className={styles.edit} disabled={policyWorking||busy||!runtime&&!!setupIssue||migrating} onClick={configure}>{runtime?'Manage shards':'Set up live collection'}</button>)}</div>

  {loaded&&!managedPolicy&&<section className={ui.tableRoster} aria-label="Sharded tables">
   <div className={ui.tableRosterHeading}><div><strong>Sharded tables</strong><p>{tableAllowance?`${tableAllowance.used} of ${tableAllowance.limit} used across your account · ${tableAllowance.plan}`:'Loading table allowance…'}</p></div><TableShardingSetup locked={policyWorking} tableAllowance={tableAllowance} label="Add table" clusterId={clusterId} policyId={policyId} policyName={policyName} strategy={strategy} keyMode={keyMode} policyKey={policyKey} nodes={storageOptions} onConfigured={id=>{setSelectedCollection(id??'');setRefresh(value=>value+1);}}/></div>
   {!!collections.filter(item=>item.table).length&&<div className={ui.tableTabs}>{collections.filter(item=>item.table).map(item=><button type="button" key={item.id} aria-pressed={runtime?.id===item.id} onClick={()=>{selectTable(item.id);}}><Database size={15}/><span>{item.table!.schema}.{item.table!.table}</span></button>)}</div>}
   {tableAllowance&&tableAllowance.remaining===0&&<p className={ui.hint} role="status">Your {tableAllowance.plan} plan has no sharded table slots left. {!tableAllowance.limit?'Check your subscription.':tableAllowance.plan.toLowerCase()==='enterprise'?'Free up a slot or request a higher limit.':<>Free up a slot or <a href="/pricing" target="_blank" rel="noopener noreferrer">upgrade your plan</a>.</>} You can still manage existing tables.</p>}
  </section>}
  {loaded&&(!runtime||managedPolicy)&&setupIssue&&<p role="status" className={ui.hint}>{setupIssue}</p>}
  {error&&<div role="alert" className={styles.error}>{error}</div>}
  {runtime&&<div className={ui.metrics}><div><span>{migrating?(runtime.table?.reusingPlacement?'Rows processed':'Rows copied'):'Routed records'}</span><strong>{(migrating ? importStatus?.imported??progress?.imported??runtime.records : runtime.records).toLocaleString()}</strong></div><div><span>Active databases</span><strong>{runtime.nodes.length}</strong></div><div><span>Copies per record</span><strong>{runtime.copies}<small>{runtime.copies===1?'No mirror':'Mirrored'}</small></strong></div></div>}
  {progress&&<div className={ui.migration}>{progress.state==='succeeded'&&<CheckCircle size={19}/>}<div><MigrationProgress key={runtime?.id} progress={progress}/>
    {importStatus?.copyRowsPerSecond!=null && <p>
      {Math.round(importStatus.copyRowsPerSecond).toLocaleString()} rows/s average
      {importStatus.copyBytesPerSecond!=null && ' / '+(importStatus.copyBytesPerSecond/1048576).toFixed(2)+' MiB/s of source data'}
      {importStatus.totalRows!=null && ' / '+Math.max(0,importStatus.totalRows-importStatus.imported).toLocaleString()+' source rows left'}
    </p>}
    {importStatus?.replaySampleAt && importStatus.state!=='succeeded' && <p>
      {importStatus.pendingKeys?.toLocaleString()}{importStatus.backlogTruncated?'+':''} pending keys
      {importStatus.oldestPendingAt && ' since '+new Date(importStatus.oldestPendingAt).toLocaleString()}
      {importStatus.replayStale ? ' / Waiting for a fresh reading' : importStatus.netDrainPerSecond!=null && !!importStatus.pendingKeys && (importStatus.netDrainPerSecond<0
        ? ' / Growing by '+Math.abs(importStatus.netDrainPerSecond).toFixed(1)+' keys/s'
        : importStatus.netDrainPerSecond===0 ? ' / No net progress' : ' / Draining '+importStatus.netDrainPerSecond.toFixed(1)+' keys/s')}
      {importStatus.catchupSeconds!=null && ' / About '+Math.max(1,Math.ceil(importStatus.catchupSeconds/60))+' min to catch up at this rate'}
      {' / sampled '+new Date(importStatus.replaySampleAt).toLocaleTimeString()}
    </p>}<p>{progress.retryAt||progress.state==='queued'||progress.state==='failed'||progress.state==='needs_review'?progress.message:initializingOnline?'Only verified shards receive application traffic.':runtime?.groupState&&runtime.groupState!=='active'||rebalancing?progress.message:migrating?'Tables become visible while rows copy. Application access starts after verification.':progress.message}</p></div></div>}
  {runtime&&<section className={ui.storage}><header><div><h4>Shard storage</h4><p>{runtime.table?`Row counts for ${runtime.table.schema}.${runtime.table.table} in each database.`:'Physical records in your connected databases.'}</p></div><span className={ui.hint} role="status">{checkingStorage?'Updating…':storageError?'Unavailable':placement?'Last inspection':'On demand'}</span><button type="button" className={styles.edit} disabled={checkingStorage} onClick={()=>setStorageRefresh(n=>n+1)}>Refresh counts</button></header>
   {storageError&&<p className={styles.error} role="alert">{storageError}</p>}
   {placement?<><div className={ui.tableScroll}><table><thead><tr><th>Database</th><th>Target table</th><th>Stored rows</th><th>{initializingOnline?'Assigned rows':'Routed records'}</th><th/></tr></thead><tbody>{placement.members.map(member=><tr key={member.id}><td><span className={ui.provider}><DatabaseProviderIcon adapter={member.adapter} size={19}/><strong>{member.name}</strong></span></td><td><code>{member.targetTable??member.table}</code><small>{member.status==='connected'?(migrating?'Table visible · migration in progress':'Public table ready'):member.status==='staging'?'Rows in private staging · awaiting publication':member.status==='preparing'?'Preparing destination table':member.status==='missing'?'Table missing · recovery pending':'Connection unavailable'}</small></td><td>{member.storage?.records.toLocaleString()??'—'}</td><td>{member.routedRecords.toLocaleString()}</td><td><button type="button" className={styles.edit} disabled={!member.storage} onClick={()=>{setInspected(member);inspector.current?.showModal();}}>{member.status==='staging'?'Preview copies':'View records'}</button></td></tr>)}</tbody></table></div><p className={ui.hint}>Checked {new Date(placement.checkedAt).toLocaleTimeString()}. During a move, counts can briefly include rows awaiting verified cleanup.</p></>:<div className={ui.storageEmpty}><Database size={20}/><p>{checkingStorage?'Reading storage from your databases…':'Refresh counts to inspect the physical copies.'}</p></div>}
   <p className={ui.storageLocation}>Storage table: <code>{runtime.table?`${runtime.table.schema}.${runtime.table.table}`:'pollybase_shards.records'}</code>. {runtime.table?(initializingOnline?'During copying, open the source database in Explorer for the full table. Preview copies shows staged rows on each database. The destination table appears in Explorer after verification and activation.':migrating?'Partial rows are a migration preview. Application access starts after verification.':'Rows retain their PostgreSQL columns and types. Internal typed history supports verified retries and migration recovery.'):'Legacy JSON document storage. Existing data is preserved; an empty collection can explicitly enroll a real table.'}</p>
  </section>}
  {runtime?.table&&importStatus&&['failed','needs_review'].includes(importStatus.state)&&<button type="button" className={styles.edit} disabled={busy} onClick={async()=>{setBusy(true);setError('');try{const response=await dashboardFetch(`/api/clusters/${clusterId}/sharding/${runtime.id}/table/retry`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmMaintenance:true})});const result=await response.json();if(!response.ok)throw Error(result.error||'Could not resume migration.');setRefresh(value=>value+1);}catch(reason){setError((reason as Error).message);}finally{setBusy(false)}}}>Resume table migration</button>}
  {runtime&&!runtime.table&&importStatus?.mode==='online' &&importStatus.state!=='succeeded'&&importStatus.snapshotComplete&&!importStatus.cutoverRequested&&<div className={styles.cutover}><strong>Ready to switch owners</strong><p>Keep serving through Pollybase while the journal catches up. Confirm only after every application has stopped using the original provider API.</p><label className={styles.member}><input type="checkbox" checked={trafficConfirmed} onChange={event=>setTrafficConfirmed(event.target.checked)}/><span>All application traffic now uses Pollybase and retries writes with the same Idempotency-Key.</span></label><button type="button" className={styles.primary} disabled={busy||!trafficConfirmed} onClick={()=>void requestCutover()}>{busy?'Requesting cutover…':'Switch to managed shards'}</button></div>}
  {runtime&&<><p className={ui.hint} role="status">{runtime.movingBuckets?`Rebalancing ${runtime.movingBuckets} buckets; reads continue.`:runtime.publicCleanupBuckets?`Removing retired public rows from ${runtime.publicCleanupBuckets} buckets.`:runtime.retiredBuckets?'Public rows moved. Private history is retained temporarily.':initializingOnline?'Online initialization · '+(runtime.table?.schema??'public')+'.'+runtime.table?.table:migrating?importStatus?.message:'Collection ready for API requests.'}{runtime.failedBuckets?` ${runtime.failedBuckets} buckets need attention.`:''}</p>{!runtime.table&&importStatus?.mode==='online'&&importStatus.state!=='succeeded'&&<p className={ui.hint}>During migration, PUT must include every source table column and its primary key must match the record URL. Primary and shard keys stay immutable.</p>}</>}
  <dialog ref={editor} className={`${styles.dialog} ${ui.manageDialog}`} aria-label={runtime?'Manage shards':'Set up live collection'} onCancel={event=>{if(busy)event.preventDefault();else setEditing(false);}}><header><div><h2>{runtime?'Manage shards':'Set up live collection'}</h2><p>{runtime?'Update membership and replication. Records rebalance in the background.':'Choose storage and an optional source table.'}</p></div><button type="button" disabled={busy} aria-label="Close shard settings" onClick={()=>{editor.current?.close();setEditing(false);}}><X size={20}/></button></header>{editing&&<form id={membershipFormId} onSubmit={event=>{event.preventDefault();void save();}}><fieldset disabled={busy||policyWorking}>
   {!runtime&&<label>Collection name<input required minLength={2} maxLength={63} pattern="[a-zA-Z0-9][a-zA-Z0-9 _-]{1,62}" value={name} onChange={event=>setName(event.target.value)}/></label>}
   {!runtime&&<><label>Import existing table (optional)<select value={source} onChange={event=>{setSource(event.target.value);setConfirmOnline(false);setSourceTable('');setSourceTables([]);}}><option value="">Start with an empty collection</option>{storageOptions.map(node=><option key={node.id} value={node.id}>{node.name}</option>)}</select></label>{source&&<><button type="button" className={styles.edit} disabled={loadingSource} onClick={()=>void inspectSource()}>{loadingSource?'Inspecting…':'Load source tables'}</button><label>Source table<select value={sourceTable} onChange={event=>{setSourceTable(event.target.value);setConfirmOnline(false);}}><option value="">Select a table</option>{sourceTables.map(table=><option key={table.oid} value={String(table.oid)} disabled={table.blockers.length>0}>{table.schema}.{table.name}{table.blockers.length?' · needs review':''}</option>)}</select></label>{selectedSource&&<><label>Migration mode<select value={importMode} onChange={event=>{setImportMode(event.target.value);setConfirmOnline(false);}}><option value="online">Online · keep serving users while copying</option><option value="snapshot">Snapshot · application writes must already be paused</option></select></label><p>Primary key: {selectedSource.key}. {importMode==='online'?'Changes are journaled while Pollybase serves the original table. After verification, routing switches to managed shards.':'Copies a consistent snapshot; later source writes are not synchronized.'}</p>{importMode==='online'&&<label className={styles.member}><input type="checkbox" checked={confirmOnline} onChange={event=>setConfirmOnline(event.target.checked)}/><span>Enable capture triggers and fence original-table writes at cutover. All future traffic must use Pollybase. Keep the source schema and capture triggers unchanged during migration.</span></label>}</>}{sourceTables.filter(table=>table.blockers.length).map(table=><p key={table.oid}>{table.schema}.{table.name}: {table.blockers.join(' ')}</p>)}</>}</>}
   {runtime?.table&&<div className={ui.dialogSection}><label>Table<select value={runtime.id} onChange={event=>{editor.current?.close();setEditing(false);selectTable(event.target.value);}}>{collections.filter(item=>item.table).map(item=><option key={item.id} value={item.id}>{item.table!.schema}.{item.table!.table}</option>)}</select></label><p>Choose the table whose shard settings you want to update.</p></div>}<section className={ui.databaseSection} aria-label="Shard databases"><h3>Shard databases</h3><p>Select the databases that will store this table.</p><div className={ui.databaseChoices}>{storageOptions.map(node=><label key={node.id} className={`${styles.member} ${ui.databaseChoice}`} data-selected={chosen.includes(node.id)}><DatabaseProviderIcon adapter={node.adapter} size={20}/><span>{node.name}</span><input type="checkbox" checked={chosen.includes(node.id)} onChange={event=>setChosen(current=>event.target.checked?[...current,node.id]:current.filter(id=>id!==node.id))}/></label>)}</div></section>
   <label>Total copies per record<select value={copies} onChange={event=>setCopies(Number(event.target.value))}><option value={2}>2 · primary + mirror (recommended)</option><option value={3}>3 · primary + two mirrors</option><option value={1}>1 · no database failure recovery</option></select></label>
   <p>{copies===1?'Single-copy sharding has no recovery copy if its database fails.':`With ${copies} copies, at least ${copies} distinct databases must be available for every write. Storage capacity improves when member count exceeds the copy count.`}</p>
   <p className={ui.formNote}>{runtime?(runtime.retiredBuckets?'Private recovery history is retained until safe cleanup finishes. Another membership change is available after that cleanup.':'Reads continue through the current owners while records are redistributed.'):'This creates a managed schema for records written through Pollybase. Snapshot mode leaves the source unchanged. Online mode installs change-capture triggers and makes the original table read-only at cutover; it keeps the original rows. Relational constraints and custom triggers are not transferred to the document API. Every write to this collection must use the Pollybase API.'}</p>
  </fieldset></form>}{editing&&<footer className={ui.manageFooter}><div>{runtime?.table&&<TableShardingSetup locked={policyWorking} tableAllowance={tableAllowance} label="Shard another table" triggerClassName={ui.secondaryAction} clusterId={clusterId} policyId={policyId} policyName={policyName} strategy={strategy} keyMode={keyMode} policyKey={policyKey} nodes={storageOptions} onConfigured={id=>{editor.current?.close();setEditing(false);if(id)setSelectedCollection(id);setRefresh(value=>value+1);}}/>}</div><div className={ui.footerActions}><button type="button" disabled={busy} className={styles.edit} onClick={()=>{editor.current?.close();setEditing(false);}}>Cancel</button><button form={membershipFormId} type="submit" className={styles.primary} disabled={policyWorking||needsInitialization||busy||!!runtime?.repairingRecords||!!runtime?.movingBuckets||!!runtime?.retiredBuckets||chosen.some(id=>!policyNodes.includes(id))||chosen.length<2||chosen.length<copies||!!source&&(!selectedSource||importMode==='online'&&!confirmOnline)}>{busy?'Applying…':runtime?'Apply changes':'Create live collection'}</button></div></footer>}</dialog>
  <dialog ref={inspector} className={`${styles.dialog} ${ui.recordsDialog}`} aria-label="Physical shard records"><header><div><span className={ui.eyebrow}>PHYSICAL STORAGE</span><h2>{inspected?.name}</h2></div><button type="button" aria-label="Close storage inspector" onClick={()=>inspector.current?.close()}><X size={20}/></button></header><p>{inspected?.status==='staging'?'Read-only preview of private copies for ':'Local rows from '}<code>{inspected?.targetTable??inspected?.table}</code>. Showing up to five rows.</p><div className={ui.samples}>{inspected?.storage?.samples.length?inspected.storage.samples.map(sample=><article key={sample.key}><header><strong>{sample.key}</strong>{inspected.status!=='staging'&&<a href={`/api/clusters/${clusterId}/sharding/${runtime?.id}/records/${encodeURIComponent(sample.key)}`} target="_blank" rel="noreferrer">Read through API ↗</a>}</header><pre>{JSON.stringify(sample.document,null,2)}</pre><small>Bucket {sample.bucket} · stored version {sample.version}</small></article>):<p>{inspected?.status==='staging'?'No rows have been staged on this database yet.':'No local live records in this collection.'}</p>}</div></dialog>
 </div>;
}
