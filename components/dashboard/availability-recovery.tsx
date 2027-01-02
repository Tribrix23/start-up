"use client";

import {useEffect,useRef,useState} from "react";
import {dashboardFetch} from "@/lib/dashboard/dashboard-fetch";
import {watchPolicies,refreshPolicies} from "@/lib/clusters/policy-polling";
import type {ReplicationJob,ReplicationSnapshot} from "@/lib/clusters/replication";
import styles from "./workspace-policies.module.css";

type Recovery={jobId:string;enabled:boolean;phase:string;failures:number;message:string;dataLossPolicy:string;maxReplicaAgeSeconds:number;fenceVerified:boolean};
export default function AvailabilityRecovery({clusterId,snapshot}:{clusterId:string;snapshot:ReplicationSnapshot|null}){
 const path="/api/clusters/"+clusterId+"/replication/availability";
 const [status,setStatus]=useState<{items:Recovery[];fencingJobIds:string[]}|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[typed,setTyped]=useState("");
 const [choice,setChoice]=useState<ReplicationJob|null>(null);
 const [lossPolicy,setLossPolicy]=useState("require_source"),[maxAge,setMaxAge]=useState(300),[acceptLoss,setAcceptLoss]=useState(false),[acceptFence,setAcceptFence]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>watchPolicies<{items:Recovery[];fencingJobIds:string[]}>(path,value=>{setStatus(value);setError("")},reason=>setError(reason.message)),[path]);
 async function save(job:ReplicationJob,enabled:boolean){
  if(busy)return;
  const target=snapshot?.targets.find(target=>target.jobId===job.id);
  setBusy(true);setError("");
  try {
   const response=await dashboardFetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({jobId:job.id,targetId:target?.id,table:job.schema+"."+job.table,enabled,confirm:true,dataLossPolicy:lossPolicy,maxReplicaAgeSeconds:maxAge,acceptDataLoss:acceptLoss,confirmInstanceFence:acceptFence})});
   const result=await response.json();
   if(!response.ok)throw Error(result.error??"Could not update recovery.");
   dialog.current?.close();setChoice(null);await refreshPolicies(path);
  }catch(reason){setError((reason as Error).message)}finally{setBusy(false)}
 }
 return <article className={styles.draft}>
  <h2>Automatic recovery</h2>
  <p>After three failed source checks, Availability verifies the replica and fences the old primary. Gateway table reads and writes switch only after the destination detaches safely.</p>
  <p>Source-verified recovery requires matching data and a reachable primary. Outage failover can recover an unreachable primary after verified external fencing, with explicit acceptance of possible asynchronous data loss. No automatic failback occurs.</p>
  {error&&<p role="alert">{error}</p>}
  {!status&&!error&&<p role="status">Loading recovery status…</p>}
  {snapshot?.jobs.filter(job=>job.state!=="stopped"||status?.items.some(item=>item.jobId===job.id)).map(job=>{
   const current=status?.items.find(item=>item.jobId===job.id);
   const targets=snapshot.targets.filter(target=>target.jobId===job.id);
   const eligible=!!status&&!error&&snapshot.limits.active&&job.schema==="public"&&job.mode==="asynchronous"&&job.desired==="active"&&["streaming","synced","incremental"].includes(job.state)&&targets.length===1&&["streaming","synced","incremental"].includes(targets[0].state);
   const switching=!!current&&current.phase!=="armed";
   return <section key={job.id}>
    <h3>{job.schema}.{job.table}</h3>
    <p>{current?.message??"Automatic recovery is off."}</p>
    {current&&<p>{current.dataLossPolicy==="allow_unreplicated"?"Outage failover · Unreplicated writes may be lost":"Source-verified recovery"}</p>}
    {current?.phase==="active"&&current.dataLossPolicy==="allow_unreplicated"&&!current.fenceVerified&&<p role="alert">External fence verification expired. Gateway traffic is blocked until it is reverified.</p>}
    {current&&<p>{current.phase==="active"?"Destination is the active primary.":current.phase==="armed"?"Source checks every 30 seconds · "+current.failures+" of 3 failed checks":current.phase==="switching"?"Verifying source fencing":"Detaching replica"}</p>}
    {!switching&&(current?.enabled
     ?<button className={styles.edit} disabled={busy} type="button" onClick={()=>void save(job,false)}>Disable automatic recovery</button>
     :<button className={styles.edit} disabled={busy||!eligible} type="button" onClick={()=>{setChoice(job);setTyped("");setLossPolicy("require_source");setMaxAge(300);setAcceptLoss(false);setAcceptFence(false);dialog.current?.showModal()}}>Enable automatic recovery</button>)}
    {!switching&&!eligible&&!current?.enabled&&<p>Requires one initialized, healthy asynchronous replica of a public table.</p>}
   </section>
  })}
  <dialog ref={dialog} className={styles.dialog} aria-label="Enable automatic recovery" onCancel={event=>{if(busy)event.preventDefault()}}>
   <h2>Enable automatic recovery?</h2>
   <p>After repeated failures, Pollybase may permanently fence the original table and promote its configured replica. Table gateway requests using the original database ID will use the new primary.</p>
   <label>Recovery policy<select disabled={busy} value={lossPolicy} onChange={event=>{setLossPolicy(event.target.value);setAcceptLoss(false);setAcceptFence(false)}}>
    <option value="require_source">Verify matching data on the source</option>
    <option value="allow_unreplicated" disabled={!choice||!status?.fencingJobIds?.includes(choice.id)}>Outage failover · May lose unreplicated writes</option>
   </select></label>
   {lossPolicy==="require_source"
    ?<p>Requires a reachable primary and matching table contents before fencing. It waits during a complete source outage.</p>
    :<>
      <p>Pollybase will isolate the original database before promoting its replica. Other tables on that source can become unavailable.</p>
      <label>Maximum age of the last successful replica sync<select disabled={busy} value={maxAge} onChange={event=>setMaxAge(Number(event.target.value))}>{[60,120,300,600,900].map(seconds=><option key={seconds} value={seconds}>{seconds} seconds</option>)}</select></label>
      <p>Last successful replica sync · {snapshot?.targets.find(target=>target.jobId===choice?.id)?.lastSyncedAt ? new Date(snapshot.targets.find(target=>target.jobId===choice?.id)!.lastSyncedAt!).toLocaleString() : "Waiting for a successful sync"}</p>
      <p>This freshness limit is checked when failover starts. It does not guarantee a maximum amount of lost data.</p>
      <label><input type="checkbox" checked={acceptLoss} disabled={busy} onChange={event=>setAcceptLoss(event.target.checked)}/>I accept that acknowledged writes missing from the replica may be lost.</label>
      <label><input type="checkbox" checked={acceptFence} disabled={busy} onChange={event=>setAcceptFence(event.target.checked)}/>I authorize Pollybase to isolate the original database before promotion.</label>
    </>}
   {choice&&!status?.fencingJobIds?.includes(choice.id)&&<p>Outage failover is unavailable for this database’s current hosting configuration. Source-verified recovery remains available.</p>}
   <p>Direct database clients must reconnect to the destination. Transactions spanning tables require separate review.</p>
   <label>Type {choice?.schema}.{choice?.table} to confirm<input value={typed} disabled={busy} autoComplete="off" onChange={event=>setTyped(event.target.value)}/></label>
   {error&&<p role="alert">{error}</p>}
   <footer>
    <button type="button" className={styles.edit} disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</button>
    <button type="button" className={styles.primary} disabled={busy||!choice||typed!==choice.schema+"."+choice.table||(lossPolicy==="allow_unreplicated"&&(!acceptLoss||!acceptFence))} onClick={()=>{if(choice)void save(choice,true)}}>{busy?"Saving…":"Enable automatic recovery"}</button>
   </footer>
  </dialog>
 </article>
}
