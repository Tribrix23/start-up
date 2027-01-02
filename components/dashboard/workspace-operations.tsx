"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";

import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import WorkspaceBackups from './workspace-backups';
import {ArrowRight,ArrowsLeftRight,CheckCircle,Database,Plus,ShieldCheck,X} from '@phosphor-icons/react';
import type {RegisteredDatabase} from '@/lib/clusters/database-overview';
import {formatDatabaseBytes} from '@/lib/clusters/database-overview';
import {policyDatabaseIDs,type TopologyGraph} from '@/lib/clusters/topology';
import WorkspaceTabs from './workspace-tabs';
import DatabaseProviderIcon from './database-provider-icon';

import ActionNotice from './action-notice';
import base from './workspace-policies.module.css';
import styles from './workspace-operations.module.css';

type LogicalReview={review?:string;changes?:string[]};
type Table={policies?:{id:string;name:string}[];logical?:{kind:'reference'|'shard';rows?:number;references?:string[];issues?:string[]};schema:string;name:string;key:string;estimatedRows:number;rowCount?:number|null;rowCountEstimated?:boolean;rowCountLowerBound?:boolean;bytes:number;managed?:boolean;columns:{name:string;type:string;required:boolean;default:string}[];blockers:string[]};
type Route={schemaOnly?:boolean;sources:string[];target:string;schema:string;table:string};
type Job={id:string;state:string;plan:{policy?:string;toPolicy?:boolean;routes:Route[]};completed:number;rows:number;message:string;createdAt:string;updatedAt:string};
const pendingReferences=(job:Job)=>job.plan.routes.some(route=>route.schemaOnly);
const active=(state:string)=>['queued','running','cancelling'].includes(state);
async function request<T>(url:string,body?:unknown,signal?:AbortSignal):Promise<T>{
 const response=await dashboardFetch(url,{method:body===undefined?'GET':'POST',cache:'no-store',headers:body===undefined?undefined:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:signal?AbortSignal.any([signal,AbortSignal.timeout(60000)]):AbortSignal.timeout(20000)});
 const result=await response.json();if(!response.ok)throw Error(result.error||'The operation could not be completed.');return result;
}

export default function WorkspaceOperations({clusterId,databases,databasesHref,policiesHref}:{clusterId:string;databases:RegisteredDatabase[]|null;databasesHref:string;policiesHref:string}){
 const [jobs,setJobs]=useState<Job[]>([]),[loaded,setLoaded]=useState(false),[loadError,setLoadError]=useState(''),[graph,setGraph]=useState<TopologyGraph|null>(null);
 const [notice,setNotice]=useState({message:'',title:'',tone:'success' as 'success'|'error',sequence:0});
 const announce=useCallback((message:string,title:string,tone:'success'|'error'='error')=>setNotice(n=>({message,title,tone,sequence:n.sequence+1})),[]);
 const isBackups=useSearchParams().get('option')==='backups';
 const pg=(databases??[]).filter(d=>d.adapter!=='mongo');
 const policies=graph?.edges.filter(p=>p.type==='sharding'&&!p.draft)??[];
 const statuses=useRef(new Map<string,string>());
 const refresh=useCallback(async(signal?:AbortSignal)=>{try{const result=await request<{jobs:Job[]}>(`/api/clusters/${clusterId}/operations`,undefined,signal);if(signal?.aborted)return;for(const job of result.jobs){const before=statuses.current.get(job.id);if(before&&before!==job.state&&['succeeded','failed'].includes(job.state))announce(job.message,job.state==='succeeded'?(pendingReferences(job)?'Copied · review relationships':'Migration verified'):'Migration needs attention',job.state==='succeeded'?'success':'error');statuses.current.set(job.id,job.state)}setJobs(result.jobs);setLoadError('');setLoaded(true)}catch(e){if(!signal?.aborted){setLoadError((e as Error).message);setLoaded(true)}}},[clusterId,announce]);
 useEffect(()=>{const controller=new AbortController();let pending=false;const update=async()=>{if(pending||document.hidden)return;pending=true;await refresh(controller.signal);pending=false};void update();const timer=setInterval(()=>void update(),5000);window.addEventListener('focus',update);return()=>{controller.abort();clearInterval(timer);window.removeEventListener('focus',update)}},[refresh]);
 useEffect(()=>{const controller=new AbortController();void request<TopologyGraph>(`/api/clusters/${clusterId}/topology`,undefined,controller.signal).then(setGraph).catch(()=>{});return()=>controller.abort()},[clusterId]);
 const dialog=useRef<HTMLDialogElement>(null),dialogContent=useRef<HTMLDivElement>(null),inspection=useRef<AbortController|null>(null);
 const [dialogHeight,setDialogHeight]=useState<number>(),[reviewed,setReviewed]=useState(false),[reviewing,setReviewing]=useState(false);
 useLayoutEffect(()=>{
  const node=dialogContent.current,panel=dialog.current;if(!node||!panel)return;
  const resize=()=>{
   if(!panel.open)return;
   const header=panel.querySelector<HTMLElement>(':scope > header'),steps=panel.querySelector<HTMLElement>(':scope > ol'),footer=panel.querySelector<HTMLElement>(':scope > footer'),body=node.parentElement;
   if(!body)return;
   const padding=getComputedStyle(body),border=getComputedStyle(panel);
   const natural=node.offsetHeight+(header?.offsetHeight??0)+(steps?.offsetHeight??0)+(footer?.offsetHeight??0)+parseFloat(padding.paddingTop)+parseFloat(padding.paddingBottom)+parseFloat(border.borderTopWidth)+parseFloat(border.borderBottomWidth);
   // Animate between actual visible heights; an oversized target gets clamped
   // by max-height immediately and makes growth appear to snap.
   setDialogHeight(Math.min(Math.ceil(natural),window.innerHeight*.9));
  };
  const observer=new ResizeObserver(resize);observer.observe(node);
  for(const element of panel.querySelectorAll(':scope > header,:scope > ol,:scope > footer'))observer.observe(element);
  window.addEventListener('resize',resize);
  return()=>{observer.disconnect();window.removeEventListener('resize',resize)};
 },[]);
 const [step,setStep]=useState(0),[sourceChoice,setSourceChoice]=useState(''),[sources,setSources]=useState<string[]>([]),[catalogs,setCatalogs]=useState<Record<string,Table[]>>({}),[selected,setSelected]=useState<string[]>([]),[layout,setLayout]=useState('combine'),[target,setTarget]=useState(''),[mapping,setMapping]=useState<Record<string,string>>({}),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[inspecting,setInspecting]=useState(false),[formError,setFormError]=useState('');
 useEffect(()=>()=>inspection.current?.abort(),[]);
 const [merge,setMerge]=useState(false),[report,setReport]=useState<LogicalReview>({});
 const name=(id:string)=>pg.find(d=>d.id===id)?.name??policies.find(p=>p.id===id)?.name??'Disconnected destination';
 const key=(t:Table)=>`${t.schema}.${t.name}`;
 const tables=catalogs[sources[0]]??[];
 const selectedPolicy=policies.find(p=>`policy:${p.id}`===sourceChoice);
 const possibleSources=selectedPolicy?policyDatabaseIDs(selectedPolicy).filter(id=>pg.some(d=>d.id===id)):sources;
 const eligibleTargets=pg.filter(d=>!sources.includes(d.id));
 const fullPolicy=!!selectedPolicy&&sources.length===policyDatabaseIDs(selectedPolicy).length;
 const logical=fullPolicy&&tables.some(t=>selected.includes(key(t))&&t.logical);
 const toPolicy=logical&&layout==='policy';
 const destinations=policies.filter(p=>p.id!==selectedPolicy?.id&&policyDatabaseIDs(p).every(id=>!sources.includes(id)));
 const included=new Set(selected);
 if(logical&&!toPolicy){
  for(const id of included){
   for(const parent of tables.find(t=>key(t)===id)?.logical?.references??[])included.add('public.'+parent);
  }
 }
 const routes:Route[]=Array.from(included).flatMap<Route>(id=>{
  const table=id.slice('public.'.length);
  if(logical||layout==='combine')return [{sources,target,schema:'public',table,schemaOnly:!selected.includes(id)}];
  return sources.map(source=>({sources:[source],target:mapping[source]??'',schema:'public',table}));
 });
 const plan={routes,confirm:true,...(logical?{policy:selectedPolicy?.id,toPolicy,merge:!toPolicy&&merge}:{})};
 function open(){inspection.current?.abort();setDialogHeight(undefined);setReviewed(false);setReport({});setMerge(false);setStep(0);setSourceChoice('');setSources([]);setCatalogs({});setSelected([]);setLayout('combine');setTarget('');setMapping({});setConfirmed(false);setFormError('');dialog.current?.showModal()}
 function chooseSource(choice:string){
  const next=choice.startsWith('policy:')?policyDatabaseIDs(policies.find(p=>`policy:${p.id}`===choice)!).filter(id=>pg.some(d=>d.id===id)):choice?[choice]:[];
  setSourceChoice(choice);setTarget('');setMapping({});chooseSources(next,choice);
 }
 function chooseSources(next:string[],choice=sourceChoice){setSources(next);setTarget('');setMerge(false);setLayout('combine');void inspect(next,choice)}
 async function inspect(chosen=sources,choice=sourceChoice){inspection.current?.abort();const controller=new AbortController();inspection.current=controller;setInspecting(chosen.length>0);setFormError('');setCatalogs({});setSelected([]);if(!chosen.length)return;try{const found:Record<string,Table[]>={};for(const source of chosen){const data=await request<{tables:Table[]}>(`/api/clusters/${clusterId}/operations/inspect`,{source,policy:choice.startsWith('policy:')?choice.slice(7):''},controller.signal);found[source]=data.tables}if(!controller.signal.aborted)setCatalogs(found)}catch(e){if(!controller.signal.aborted)setFormError((e as Error).message)}finally{if(inspection.current===controller)setInspecting(false)}}
 function blockers(t:Table){if(fullPolicy&&t.logical){
   return [...new Set(sources.flatMap(source=>{
    const hint=catalogs[source]?.find(other=>key(other)===key(t))?.logical;
    return hint?.kind===t.logical?.kind?hint?.issues??[]:[`Check policy enrollment on ${name(source)}.`];
   }))];
  }
  if(t.policies?.length&&!fullPolicy)return ['Select all databases in the owning policy to include each logical row once.'];
  const messages=new Set(t.blockers),missing:string[]=[];for(const source of sources){const match=catalogs[source]?.find(other=>key(other)===key(t));if(!match)missing.push(name(source));else{match.blockers.forEach(b=>messages.add(b));if(JSON.stringify(match.columns)!==JSON.stringify(t.columns)||match.key!==t.key)messages.add(`Schema differs on ${name(source)}.`)}}if(missing.length)messages.add(`Not found on ${missing.join(', ')}. Select only source databases containing this table.`);return [...messages]}
 const managedTable=(t:Table)=>sources.some(source=>catalogs[source]?.some(other=>key(other)===key(t)&&other.managed));
 const hasManagedTables=tables.some(managedTable);
 function rowCountLabel(t:Table){
  if(fullPolicy&&t.logical)return t.logical.kind==='reference'?'Shared reference rows':t.logical.rows==null?'Logical count unavailable':t.logical.rows.toLocaleString()+' logical rows';
  let total=0,estimated=false,lowerBound=false,unknown=false;
  for(const source of sources){
   const table=catalogs[source]?.find(other=>key(other)===key(t));if(!table)continue;
   if(table.rowCount!=null){total+=table.rowCount;estimated||=!!table.rowCountEstimated;lowerBound||=!!table.rowCountLowerBound}
   else if(table.estimatedRows>0){total+=table.estimatedRows;estimated=true}
   else unknown=true;
  }
  if(unknown&&total===0)return 'Row count unavailable';
  const unit=managedTable(t)?'physical rows':'rows';
  if(lowerBound||unknown)return estimated?'Row count unavailable':`${total.toLocaleString()}+ ${unit}`;
  return `${estimated?'~':''}${total.toLocaleString()} ${unit}${estimated?' (estimated)':''}`;
 }
 async function review(){inspection.current?.abort();const controller=new AbortController();inspection.current=controller;setReport({});setStep(2);setReviewed(false);setConfirmed(false);setFormError('');setReviewing(true);try{const result=await request<LogicalReview>(`/api/clusters/${clusterId}/operations/review`,plan,controller.signal);if(!controller.signal.aborted){setReport(result);setReviewed(true)}}catch(e){if(!controller.signal.aborted)setFormError((e as Error).message)}finally{if(inspection.current===controller)setReviewing(false)}}
 async function start(){if(busy||!confirmed)return;setBusy(true);setFormError('');try{await request(`/api/clusters/${clusterId}/operations`,{...plan,review:report.review});dialog.current?.close();announce('The migration is queued. You can leave this page and return to its progress.','Migration queued','success');await refresh()}catch(e){setFormError((e as Error).message);announce((e as Error).message,'Could not start migration')}finally{setBusy(false)}}
 async function control(job:Job,action:'retry'|'cancel'){if(action==='cancel'&&!window.confirm('Stop this migration? Verified destination tables and all source data will be retained.'))return;try{await request(`/api/clusters/${clusterId}/operations/${job.id}/${action}`,{});await refresh()}catch(e){announce((e as Error).message,'Could not update migration')}}
 const canContinue=step===0?selected.length>0&&sources.length<=16&&!inspecting:step===1?routes.length>0&&routes.length<=32&&routes.every(r=>!!r.target)&&new Set(routes.map(r=>`${r.target}:${r.schema}:${r.table}`)).size===routes.length:true;

 return <div className={`${base.policies} ${styles.workspace}`}>
  <ActionNotice {...notice}/>
  <header className={base.header}><div><h1>Data Operations</h1><p>Move your data, verify the result, and keep the original until you are ready.</p></div>{!isBackups&&<button className={base.primary} type="button" onClick={open} disabled={!databases}><Plus size={17}/>Plan migration</button>}</header>
  <WorkspaceTabs dock urlKey="option" label="Data operations" items={[
   {id:'migrations',label:'Migrations',className:styles.panel,content:<>
    <div className={styles.intro}><div><span className={styles.eyebrow}>MIGRATIONS</span><h2>Choose where your data goes.</h2><p>Copy tables to a database or move logical rows between sharding policies.</p></div></div>
    {loadError&&<div className={styles.error} role="alert">{loadError} <button onClick={()=>void refresh()}>Retry</button></div>}
    {!loaded?<div className={styles.skeleton} aria-label="Loading migrations"><span/><span/><span/></div>:!jobs.length?<div className={styles.empty}><span className={styles.emptyIcon}><ArrowsLeftRight size={23}/></span><h3>Your next move starts here</h3><p>Choose source tables and their destinations. Pollybase checks compatibility, copies in the background, and verifies every published table.</p><button className={base.primary} onClick={open}>Plan migration<ArrowRight size={16}/></button></div>:<div className={styles.jobs}>{jobs.map(job=><article key={job.id} className={styles.job}><header><div><h3>{job.plan.routes.length} destination {job.plan.routes.length===1?'table':'tables'}</h3><p>{new Date(job.createdAt).toLocaleString()}</p></div><span className={styles.status} data-state={job.state}>{job.state==='succeeded'?(pendingReferences(job)?'Copied · review relationships':'Verified'):job.state==='running'?'Copying & verifying':job.state}</span></header><div className={styles.routeSummary}>{job.plan.routes.slice(0,4).map((r,i)=><div key={i}><span>{r.sources.map(name).join(' + ')}</span><ArrowRight size={14}/><strong>{name(r.target)}</strong><code>{r.schema}.{r.table}{r.schemaOnly?' · structure only':''}</code></div>)}{job.plan.routes.length>4&&<small>+{job.plan.routes.length-4} more mappings</small>}</div><progress aria-label="Verified tables" max={job.plan.routes.length} value={job.completed}/><div className={styles.progressText}><span>{job.completed} / {job.plan.routes.length} tables verified</span><span>{job.rows.toLocaleString()} {job.plan.policy?(job.state==='succeeded'?'rows copied':'rows processed'):'rows in current / last table'}</span></div><p role="status">{job.message}</p><footer>{job.state==='failed'&&<button className={base.edit} onClick={()=>void control(job,'retry')}>{job.plan.policy?'Retry migration':'Retry unfinished tables'}</button>}{active(job.state)&&<button className={base.edit} disabled={job.state==='cancelling'} onClick={()=>void control(job,'cancel')}>{job.state==='cancelling'?'Stopping…':'Stop migration'}</button>}{job.state==='succeeded'&&<span><ShieldCheck size={16}/>Source data retained · routing unchanged</span>}</footer></article>)}</div>}
   </>},
   {id:'backups',label:'Backups & Recovery',className:styles.panel,content:<WorkspaceBackups clusterId={clusterId} databases={databases} databasesHref={databasesHref}/>}
  ]}/>
  <dialog ref={dialog} className={styles.dialog} style={{height:dialogHeight}} aria-labelledby="migration-title" onCancel={e=>{if(busy)e.preventDefault();else inspection.current?.abort()}}>
   <header><div><span className={styles.eyebrow}>PLAN MIGRATION</span><h2 id="migration-title">{['Choose your source','Choose destinations','Review your migration'][step]}</h2></div><button type="button" aria-label="Close migration" disabled={busy} onClick={()=>{inspection.current?.abort();dialog.current?.close()}}><X size={20}/></button></header>
   <ol className={styles.steps}>{['Source','Destination','Review'].map((label,i)=><li key={label} data-active={step===i} data-done={step>i}><span>{step>i?<CheckCircle size={17}/>:i+1}</span>{label}</li>)}</ol>
   <div className={styles.body}><div ref={dialogContent} className={styles.bodyInner}>
    {step===0?<>
     <label>Source<select value={sourceChoice} onChange={e=>chooseSource(e.target.value)}><option value="">Choose a database or policy</option><optgroup label="Sharding policies">{policies.map(p=><option key={p.id} value={`policy:${p.id}`}>{p.name||'Sharding policy'} · {policyDatabaseIDs(p).length} databases</option>)}</optgroup><optgroup label="Databases">{pg.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</optgroup></select></label>
     {selectedPolicy&&<fieldset className={styles.sourceList}><legend>Source databases</legend>{possibleSources.map(id=><label key={id}><input type="checkbox" checked={sources.includes(id)} onChange={e=>chooseSources(e.target.checked?[...sources,id]:sources.filter(v=>v!==id))}/><DatabaseProviderIcon adapter={pg.find(database=>database.id===id)?.adapter??''} size={18}/><span>{name(id)}</span></label>)}<small>{sources.length===possibleSources.length?'All policy databases selected.':`${sources.length} of ${possibleSources.length} selected · partial policy copy`}</small></fieldset>}
     {!pg.length&&<p>No PostgreSQL databases connected. <Link href={databasesHref}>Connect a database</Link></p>}
     {inspecting&&<section className={styles.tableLoading} aria-busy="true" aria-label="Loading source tables"><p role="status">Loading source tables…</p><div aria-hidden="true"><span/><span/><span/></div></section>}
     {!!sources.length&&!!formError&&!inspecting&&<button type="button" className={base.edit} onClick={()=>void inspect()}>Retry loading tables</button>}
     {Object.keys(catalogs).length>0&&<section className={styles.tableList}>
      <h3>Tables to copy</h3><p>Column types, supported defaults, nullability and primary keys are preserved. Non-unique indexes and source grants are excluded.</p>
      {hasManagedTables&&<div className={styles.tableNotice}><ShieldCheck size={18}/><p>{fullPolicy?'Select a managed table to copy each current record once. Related tables include structure only unless you also select their rows. Copy ordinary tables in a separate job.':'Select the owning policy and all its databases to migrate managed tables.'}</p></div>}
      {tables.length?tables.map(t=>{
       const reasons=blockers(t),managed=managedTable(t),unavailable=reasons.length>0;
       const separate=selected.length>0&&logical!==!!(fullPolicy&&t.logical);
       return <article className={styles.tableCard} key={key(t)} data-unavailable={unavailable}>
        <label className={styles.tableChoice}><input type="checkbox" disabled={unavailable||separate} checked={selected.includes(key(t))} onChange={e=>{setTarget('');setLayout('combine');setMerge(false);setSelected(v=>e.target.checked?[...v,key(t)]:v.filter(id=>id!==key(t)))}}/><span><span className={styles.tableHeading}><strong>{key(t)}</strong>{unavailable&&<span className={styles.tableBadge}>{managed?'Managed by policy':'Needs review'}</span>}</span>{!selected.includes(key(t))&&included.has(key(t))&&<small>Structure included · select to copy rows too</small>}<small>{rowCountLabel(t)} · {formatDatabaseBytes(sources.reduce((sum,id)=>sum+(catalogs[id]?.find(v=>key(v)===key(t))?.bytes??0),0))} · {t.columns.length} {t.columns.length===1?'column':'columns'}</small></span></label>
        {!fullPolicy&&t.policies?.filter(owner=>policies.some(p=>p.id===owner.id)).map(owner=><button type="button" key={owner.id} className={styles.textButton} onClick={()=>chooseSource('policy:'+owner.id)}>Use {owner.name} · all members <ArrowRight size={14}/></button>)}
        {unavailable&&<details className={styles.tableDetails}><summary>Why this table is unavailable</summary><ul>{reasons.map(reason=><li key={reason}>{reason}</li>)}</ul></details>}
       </article>
      }):<p>No public tables found.</p>}
      {hasManagedTables&&<Link href={policiesHref} className={styles.textButton} onClick={()=>{inspection.current?.abort();dialog.current?.close()}}>Redistribute managed shards instead<ArrowRight size={14}/></Link>}
     </section>}
    </>:step===1?<>
     {logical?<><div className={styles.choices}>
      <button type="button" aria-pressed={!toPolicy} onClick={()=>{setLayout('combine');setTarget('')}}><Database size={21}/><strong>One database</strong><span>Combine logical rows and restore relationships in PostgreSQL.</span></button>
      <button type="button" aria-pressed={toPolicy} disabled={!destinations.length||selected.some(id=>tables.find(t=>key(t)===id)?.logical?.kind!=='shard')} onClick={()=>{setLayout('policy');setTarget('')}}><Database size={21}/><strong>Another policy</strong><span>Requires a separate policy with matching sharded tables and existing parent rows.</span></button>
     </div>
     {toPolicy?<label>Destination policy<select value={target} onChange={e=>setTarget(e.target.value)}><option value="">Choose policy</option>{destinations.map(p=><option key={p.id} value={p.id}>{p.name} · {policyDatabaseIDs(p).map(name).join(', ')}</option>)}</select></label>:<label className={styles.confirm}><input type="checkbox" checked={merge} onChange={e=>setMerge(e.target.checked)}/>Reuse compatible tables and add missing columns. Existing access permissions apply to copied rows. Conflicting keys stop the copy.</label>}
     </>:<div className={styles.choices}>{[{id:'combine',title:'Combine into one database',description:'Merge the selected tables. Conflicting primary keys stop the copy.'},{id:'separate',title:'Keep databases separate',description:'Choose one destination for each source database.'}].map(item=><button type="button" key={item.id} aria-pressed={layout===item.id} onClick={()=>setLayout(item.id)}><Database size={21}/><strong>{item.title}</strong><span>{item.description}</span></button>)}</div>}
     {!toPolicy&&!eligibleTargets.length&&<p>Connect a destination outside the selected sources. <Link href={databasesHref}>Connect database</Link></p>}
     {toPolicy?null:layout==='combine'?<label>Destination database<select value={target} onChange={e=>setTarget(e.target.value)}><option value="">Choose destination</option>{eligibleTargets.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>:sources.map(source=><label key={source}><span className={styles.mappingLabel}><span title={name(source)}>{name(source)}</span><ArrowRight size={14} aria-hidden="true"/><span>Destination</span></span><select value={mapping[source]??''} onChange={e=>setMapping(m=>({...m,[source]:e.target.value}))}><option value="">Choose destination</option>{eligibleTargets.map(d=><option key={d.id} value={d.id} disabled={Object.entries(mapping).some(([id,target])=>id!==source&&target===d.id)}>{d.name}</option>)}</select></label>)}
     <div className={styles.note}><ShieldCheck size={19}/><p>{logical?'The worker rechecks membership and schema before copying. Pause writes until verification finishes.':'Destinations need space and permission to create tables. Existing tables are never overwritten.'}</p></div>
    </>:<>
     <div className={styles.reviewTitle}><ShieldCheck size={23}/><div><h3>{routes.length} destination {routes.length===1?'table':'tables'} · {sources.length} {sources.length===1?'source':'sources'}</h3><p>{toPolicy?'Route through destination policy':layout==='combine'?'Consolidate with duplicate-key rejection':'Preserve separate databases'}</p></div></div>
     <div className={styles.reviewMappings}>{routes.map((r,i)=><div key={i}><span>{r.sources.map(name).join(' + ')}</span><ArrowRight size={16}/><strong>{name(r.target)}</strong><code>{r.schema}.{r.table}{r.schemaOnly?' · structure only':''}</code></div>)}</div>
     {logical?<ul className={styles.reviewNotes}>
      {report.changes?.map((change,i)=><li key={i}>{change}</li>)}
      {routes.some(r=>r.schemaOnly)&&<li>Related tables marked structure only receive no data. Existing references may be unresolved. Load the parent rows in a separate job with compatible table reuse to validate the pending foreign keys.</li>}
      <li>{toPolicy?'Logical writes commit together. Projection publication can be retried after commit.':'All selected tables commit together. A conflict rolls back the entire copy.'}</li>
      <li>Source data and routing stay unchanged. Pause writes on both sides.</li>
     </ul>:<ul className={styles.reviewNotes}><li>Copy and verify row counts and row contents before each destination table becomes visible.</li><li>Publish each table independently. A later failure retains already verified tables; retry continues with unfinished tables.</li><li>Keep every source table. Application routing stays unchanged; switch it after reviewing the result.</li><li>Source snapshots are consistent per database. Pause writes across all selected sources for a consistent consolidation.</li></ul>}
     <p role="status">{reviewing?'Checking source schemas and destination permissions…':reviewed?'Source schemas and destination availability checked. Duplicate keys are checked during copying.':'Resolve the issue below, then go Back and review again.'}</p>
     <label className={styles.confirm}><input type="checkbox" disabled={!reviewed||reviewing} checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I have paused writes and reviewed these destinations, schema limitations and mappings.</label>
    </>}
    {formError&&<p className={styles.error} role="alert">{formError}</p>}
   </div></div>
   <footer><button type="button" className={base.edit} disabled={busy||reviewing} onClick={()=>step?setStep(step-1):dialog.current?.close()}>{step?'Back':'Cancel'}</button>{step<2?<button type="button" className={base.primary} disabled={!canContinue} onClick={()=>{setFormError('');if(step===1)void review();else setStep(step+1)}}>Continue<ArrowRight size={15}/></button>:<button type="button" className={base.primary} disabled={!confirmed||!reviewed||busy||reviewing} onClick={()=>void start()}>{busy?'Queuing…':'Start verified copy'}</button>}</footer>
  </dialog>
 </div>;
}
