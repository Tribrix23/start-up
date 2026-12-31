"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";
import {useEffect,useRef,useState} from 'react';
import {generatedBatches,runGeneratedBatches,batchNotice,type BatchProgress} from '@/lib/clusters/generated-batches';
import type {Source} from '@/lib/clusters/explorer';
import {executeSQLScript,type ScriptEntry} from '@/lib/clusters/sql-script';
import {SQLCode} from './sql-editor';
import styles from './explorer-actions.module.css';
import base from './workspace-policies.module.css';
import layout from './sql-script-dialog.module.css';

export default function SQLScriptDialog({statements,source,cluster,close,done,refresh}:{refresh:()=>void;statements:string[];source:Source;cluster:string;close:()=>void;done:(summary:string)=>void}){
 const atomic=statements.some(sql=>/^(?:BEGIN|START\s+TRANSACTION|COMMIT|ROLLBACK|SAVEPOINT|RELEASE|END)\b/i.test(sql));
 const rollback=/^ROLLBACK$/i.test(statements.at(-1)??"");
 const stop=useRef(false);
 const [progress,setProgress]=useState<BatchProgress|null>(null);
 const [stopping,setStopping]=useState(false);
 useEffect(()=>()=>{stop.current=true},[]);
 const ref=useRef<HTMLDialogElement>(null),controller=useRef<AbortController|null>(null);
 const [checking,setChecking]=useState(true),[error,setError]=useState(''),[confirmation,setConfirmation]=useState(''),[busy,setBusy]=useState(false),[entries,setEntries]=useState<ScriptEntry[]>([]),[finished,setFinished]=useState(false);
 const endpoint=`/api/clusters/${cluster}/databases/${source.id}/explore`;
 useEffect(()=>{
  ref.current?.showModal();const abort=new AbortController();controller.current=abort;
  async function check(){
   try{
    if(statements.length>50)throw Error('Run up to 50 statements in one script.');
    if(atomic){
      const r=await dashboardFetch(endpoint+'?sqlwrite=1',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({statements,confirmed:false}),signal:abort.signal});
      const data=await r.json();
      if(!r.ok||!data.atomic)throw Error(data.error||'Transaction validation unavailable.');
      return;
    }
    for(let i=0;i<statements.length;i++){
     if(/^\s*SELECT\b/i.test(statements[i]))continue;
     const r=await dashboardFetch(endpoint+'?sqlwrite=1',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sql:generatedBatches(statements[i])?.preview??statements[i]}),signal:abort.signal});
     const data=await r.json();
     if(!r.ok)throw Error(`Statement ${i+1}: ${data.error||'Could not validate SQL.'}`);
     if(data.managed)throw Error(`Statement ${i+1} targets a sharded table. Run it separately through its policy.`);
    }
   }catch(e){if(!abort.signal.aborted)setError((e as Error).message)}finally{if(!abort.signal.aborted)setChecking(false)}
  }
  void check();return()=>abort.abort();
 },[endpoint,statements,atomic]);
 async function run(){
  if(busy||checking||error||confirmation!=='RUN ALL'||finished)return;
  stop.current=false;setBusy(true);
  if(atomic){
   try{
    const response=await dashboardFetch(endpoint+'?sqlwrite=1',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({statements,confirmed:true}),signal:AbortSignal.any([controller.current!.signal,AbortSignal.timeout(25000)])});
    const data=await response.json();
    if(!response.ok||data.committed!==!rollback||!Array.isArray(data.results))throw Error(data.error||'Verify the transaction outcome before retrying.');
    setEntries(statements.map((sql,i)=>({statement:i+1,status:'completed',result:i===0||i===statements.length-1?sql:data.results[i-1]})));
    if(data.committed)refresh();
   }catch(e){setError((e as Error).message+' Verify the outcome before retrying if the connection was lost.')}
   finally{setBusy(false);setFinished(true)}
   return;
  }
  let attemptedWrite=false;
  const result=await executeSQLScript(statements,async sql=>{
   const write=!/^\s*SELECT\b/i.test(sql);
   if(stop.current)throw Error('Script stopped.');
   const send=async(sql:string)=>{
   if(write)attemptedWrite=true;
   const response=await dashboardFetch(endpoint+(write?'?sqlwrite=1':''),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(write?{sql,confirmedSQL:sql,confirmed:true,policy:'',members:[source.id]}:{sql}),signal:AbortSignal.any([controller.current!.signal,AbortSignal.timeout(25000)])});
   const data=await response.json();if(!response.ok)throw Error(data.error||'Could not execute statement.');return data;
   };
   const batches=generatedBatches(sql);
   if(!batches)return send(sql);
   try{return await runGeneratedBatches(batches,send,setProgress,()=>stop.current)}
   finally{setProgress(null)}
  },entry=>setEntries(values=>[...values,entry]));
  // Earlier statements can be committed even if a later statement failed.
  if(attemptedWrite)refresh();
  if(controller.current?.signal.aborted)return;
  setBusy(false);setFinished(true);
  if(result.failed)setError(`Stopped at statement ${result.failed}. ${result.completed} earlier statement(s) completed and remain committed. Later statements were not run. If the failure was a timeout or connection loss, verify its outcome before retrying.`);
 }
 return <dialog ref={ref} className={styles.popup+' '+layout.dialog} aria-labelledby="run-all-title" onCancel={e=>{e.preventDefault();if(!busy)close()}}>
  <header><h2 id="run-all-title">Run all · {statements.length} statements</h2><button type="button" aria-label="Close script" disabled={busy} onClick={close}>×</button></header>
  <div className={layout.body}>
   <strong>Database: {source.name}</strong>
   {atomic?<p>One transaction on this database. {rollback?'ROLLBACK discards all changes.':'COMMIT applies all changes together.'} A statement error rolls back the entire transaction. Table privileges affect existing PostgreSQL roles.</p>:<>
   <p>Statements run in order. Execution stops at the first error. Earlier successful changes remain committed.</p>
   <p>Write syntax is checked before execution. PostgreSQL checks table dependencies and permissions when each statement runs. Unsupported write syntax is reported before any writes begin. SELECT syntax is checked when its statement runs.</p></>}
   {statements.some(sql=>generatedBatches(sql))&&<p>{batchNotice}</p>}{busy&&progress&&<p role="status">{progress.completed.toLocaleString()} of {progress.total.toLocaleString()} rows committed</p>}
   {checking&&<p role="status">Checking script syntax…</p>}
   {statements.map((sql,i)=><details key={i} open={statements.length<=3}><summary>Statement {i+1} · {entries[i]?.status??(busy&&entries.length===i?'running':'pending')}</summary><pre className={styles.sqlPreview}><SQLCode sql={sql}/></pre>{entries[i]?.error&&<p role="alert">{entries[i].error}</p>}{entries[i]?.result!==undefined&&<pre className={styles.sqlPreview}>{JSON.stringify(entries[i].result,null,2)?.slice(0,12000)}</pre>}</details>)}
   {error&&<p role="alert">{error}</p>}

  </div>
  <footer>{busy&&progress&&<button type="button" className={base.edit} disabled={stopping} onClick={()=>{stop.current=true;setStopping(true)}}>{stopping?'Stopping…':'Stop after batch'}</button>}{!finished&&!checking&&!error&&<label className={layout.confirmation}>Type RUN ALL to confirm<input autoComplete="off" disabled={busy} value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></label>}<button className={base.edit} disabled={busy} onClick={()=>{if(finished&&!error)done(atomic?(rollback?"Transaction rolled back.":"Transaction committed."):`${entries.filter(e=>e.status==='completed').length} of ${statements.length} statements completed.`);else close()}}>{finished?'Done':'Cancel'}</button>{!finished&&<button className={base.primary} disabled={busy||checking||!!error||confirmation!=='RUN ALL'} onClick={()=>void run()}>{busy?`Running ${entries.length+1} of ${statements.length}…`:'Run all statements'}</button>}</footer>
 </dialog>;
}
