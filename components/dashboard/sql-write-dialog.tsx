"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";
import {generatedBatches,runGeneratedBatches,batchNotice,type BatchProgress} from '@/lib/clusters/generated-batches';
import ActionNotice from "./action-notice";
import {CircleNotch} from "@phosphor-icons/react";
import {useEffect,useRef,useState} from "react";
import type {Source} from "@/lib/clusters/explorer";
import type {TopologyGraph} from "@/lib/clusters/topology";
import {schemaTargets,createTableTargets} from "@/lib/clusters/explorer-targets";
import {SQLCode} from "./sql-editor";
import DatabaseProviderIcon from "./database-provider-icon";
import RoundedSelect from "./rounded-select";
import base from "./workspace-policies.module.css";
import styles from "./explorer-actions.module.css";

type Preview={plan:{Action:string;Schema:string;Table:string;Column:string;Object?:string};managed:boolean;policy:string};
export default function SQLWriteDialog({sql,cluster,selected,databases,close,done,refresh}:{refresh:()=>void;sql:string;cluster:string;selected:Source[];databases:Source[];close:()=>void;done:(summary:string)=>void}){
 const stop=useRef(false);
 const [progress,setProgress]=useState<BatchProgress|null>(null);
 const [stopping,setStopping]=useState(false);
 useEffect(()=>()=>{stop.current=true},[]);
 const batches=generatedBatches(sql);
 const dialog=useRef<HTMLDialogElement>(null);
 const [preview,setPreview]=useState<Preview|null>(null),[graph,setGraph]=useState<TopologyGraph|null>(null);
 const [scope,setScope]=useState(""),[database,setDatabase]=useState("");
 const [confirmation,confirm]=useState("");
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{
  dialog.current?.showModal();
  const ctrl=new AbortController();
  async function load(){
   try{
    const [a,b]=await Promise.all([
     dashboardFetch("/api/clusters/"+cluster+"/databases/"+selected[0].id+"/explore?sqlwrite=1",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sql:generatedBatches(sql)?.preview??sql}),signal:ctrl.signal}),
     dashboardFetch("/api/clusters/"+cluster+"/topology",{cache:"no-store",signal:ctrl.signal})
    ]);
    const [plan,topology]=await Promise.all([a.json(),b.json()]);
    if(!a.ok||!b.ok)throw Error(plan.error||topology.error||"Could not prepare SQL.");
    if(plan.managed&&generatedBatches(sql))throw Error("Large generated inserts require an unsharded table.");
    if(!ctrl.signal.aborted){setPreview(plan);setGraph(topology)}
   }catch(e){if(!ctrl.signal.aborted)setError((e as Error).message)}
  }
  void load();
  return ()=>ctrl.abort();
 },[sql,cluster,selected]);
 const creating=preview?.plan.Action==="create";
 const setup=!!preview&&['index','function','trigger','drop-trigger','extension'].includes(preview.plan.Action);
 const targets=graph?(setup?createTableTargets(graph,selected).filter(t=>!t.policy):creating?createTableTargets(graph,selected):schemaTargets(graph,selected,databases)):[];
 const chosen=targets.find(t=>t.id===scope)??(targets.length===1?targets[0]:undefined);
 const members=chosen?.members??[];
 const schemaChange=!!preview&&["create","add","drop","rename"].includes(preview.plan.Action);
 const routed=!!preview?.managed&&chosen?.policy===preview.policy;
 const picked=members.includes(database)?database:members.length===1?members[0]:"";
 const node=schemaChange||routed?(selected.find(db=>members.includes(db.id))?.id??members[0]):picked;
 async function execute(){
  if(busy||progress||!preview||!chosen||!node||confirmation!=="RUN")return;
  stop.current=false;setStopping(false);setBusy(true);setError("");
  try{
   const send=async(sql:string)=>{
   const response=await dashboardFetch("/api/clusters/"+cluster+"/databases/"+node+"/explore?sqlwrite=1",{
    method:"POST",headers:{"Content-Type":"application/json"},signal:AbortSignal.timeout(20000),
    body:JSON.stringify({sql,confirmedSQL:sql,confirmed:true,policy:chosen.policy,members})
   });
   const result=await response.json();
   if(!response.ok)throw Error(result.error||"Write outcome uncertain. Refresh records before retrying.");
   return result;
   };
   const result=batches?await runGeneratedBatches(batches,send,setProgress,()=>stop.current):await send(sql);
   if(result.jobId&&result.state!=="succeeded"){done("Cascade queued. Progress and recovery status appear in the workspace.");return}
   const count=result.affected??result.inserted;
   if(creating){done(`Table creation completed on ${result.databases} database(s).${result.skipped?` ${result.skipped} existing table(s) left unchanged.`:""}`);return}
   done(count===undefined?"Schema change completed.":count+" "+(count===1?"row":"rows")+" affected.");
  }catch(e){setError((e as Error).message);setBusy(false)}
  finally{refresh()}
 }
 return <dialog ref={dialog} className={styles.popup+" "+styles.insertDialog} aria-labelledby="sql-write-title" onCancel={e=>{if(busy)e.preventDefault();else close()}}>
  <header><h2 id="sql-write-title">Confirm SQL changes</h2><button type="button" disabled={busy} aria-label="Close confirmation" onClick={close}>×</button></header>
  <form onSubmit={e=>{e.preventDefault();void execute()}}>
   <fieldset className={styles.fields} disabled={busy}>
    <pre className={styles.sqlPreview}><SQLCode sql={sql}/></pre>
    {batches&&<p>{batches.total.toLocaleString()} rows. {batchNotice}</p>}{busy&&progress&&<p role="status">{progress.completed.toLocaleString()} of {progress.total.toLocaleString()} rows committed</p>}
    {!preview&&!error&&<p role="status">Checking statement and targets…</p>}
    {preview&&<>
      <strong>{preview.plan.Action.toUpperCase()} · {preview.plan.Schema}.{preview.plan.Table||preview.plan.Object}</strong>
      <label>Apply to<RoundedSelect value={chosen?.id??""} onChange={e=>{setScope(e.target.value);setDatabase("");confirm("");setError("")}}>
       <option value="" disabled>Choose policy or database</option>
       {targets.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
      </RoundedSelect></label>
      <div className={styles.members}>{members.map(id=>{
       const db=databases.find(db=>db.id===id);
       return <span key={id}><DatabaseProviderIcon adapter={db?.adapter??""} size={15}/>{db?.name??"Disconnected"}</span>;
      })}</div>
      {chosen&&!schemaChange&&!routed&&members.length>1&&<label>Database<RoundedSelect value={picked} onChange={e=>setDatabase(e.target.value)}>
       <option value="" disabled>Choose database in this policy</option>
       {members.map(id=><option key={id} value={id}>{databases.find(db=>db.id===id)?.name??"Disconnected"}</option>)}
      </RoundedSelect></label>}
      <p>{creating?"Creates the table on the selected database or every member of the selected policy. IF NOT EXISTS leaves existing tables unchanged; it does not verify their structure.":schemaChange?"This changes the table structure across the chosen policy’s members. Existing sharded-column migration restrictions apply.":routed?"Pollybase routes this write through the policy and updates the shard replicas.":"This writes to the chosen database."}</p>
      <p>UPDATE and DELETE require WHERE and support up to 100 matched rows per execution. Sharded writes and multi-database changes can complete partially if interrupted.</p>
      <label><span>Type <strong>RUN</strong> to confirm</span><input autoComplete="off" value={confirmation} onChange={e=>confirm(e.target.value)}/></label>
    </>}
    <ActionNotice message={error} title="Could not execute SQL"/>
   </fieldset>
   <footer>{busy&&progress&&<button type="button" className={base.edit} disabled={stopping} onClick={()=>{stop.current=true;setStopping(true)}}>{stopping?'Stopping…':'Stop after batch'}</button>}<button type="button" className={base.edit} disabled={busy} onClick={close}>Cancel</button>
    <button className={base.primary} aria-busy={busy} disabled={busy||!!progress||!preview||!chosen||!node||confirmation!=="RUN"}>
     {busy?<span className={styles.executing}><CircleNotch size={16} weight="bold" aria-hidden="true"/>Executing…</span>:"Confirm and execute"}
    </button></footer>
  </form>
 </dialog>;
}
