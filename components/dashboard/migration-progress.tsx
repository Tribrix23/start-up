"use client";

import {useEffect,useState} from 'react';
import styles from './migration-progress.module.css';

export type MigrationSnapshot={measurement?:{rate:number;seconds:number};reusingPlacement?:boolean;id?:string;state:string;schema:string;table:string;phase?:string;imported:number;totalRows?:number|null;etaSeconds?:number|null;message?:string;currentOwner?:string;retryCount?:number;retryAt?:string|null};

function phaseLabel(progress:MigrationSnapshot){
 const table=`${progress.schema}.${progress.table}`;
 const rows=`${progress.imported.toLocaleString()}${typeof progress.totalRows==='number'?` / ${progress.totalRows.toLocaleString()}`:''} rows`;
 if(progress.state==='succeeded')return `${table} is ready`;
 if(progress.state==='queued'&&progress.retryAt)return `${table} · Retry ${progress.retryCount} scheduled for ${new Date(progress.retryAt).toLocaleTimeString()}`;
 if(['failed','needs_review'].includes(progress.state))return `${table} needs attention`;
 switch(progress.phase){
  case 'cleaning':return `Moving ${table} · cleaning ${progress.imported.toLocaleString()} / ${progress.totalRows??0} retired buckets`;
  case 'repairing':return `Restoring ${table} · ${progress.imported.toLocaleString()} / ${progress.totalRows??0} rows`;
  case 'rebalancing':return `Redistributing ${table} · ${progress.imported.toLocaleString()} / ${progress.totalRows??256} buckets`;
  case 'freezing':return `Securing ${table} for copying`;
  case 'copying':return `${progress.reusingPlacement?'Reconciling':'Copying'} ${table} · ${rows}`+(progress.measurement?` · ${progress.measurement.rate.toFixed(1)} rows/s (${progress.measurement.seconds}s avg)`:'');
  case 'verifying':return `Verifying ${table} · ${rows}`;
  case 'activating':return `Publishing ${table} on each shard`;
  case 'catching_up':return `Applying recent changes to ${table} · ${rows}`;
  case 'awaiting_cutover':return `Waiting to switch ${table} traffic`;
  case 'fenced':return `Finalizing ${table}`;
  default:return `Preparing ${table} for sharding`;
 }
}
export function MigrationBadge({progress}:{progress:MigrationSnapshot}){
 const active=!progress.retryAt&&!['failed','needs_review','succeeded'].includes(progress.state);
 return <FlipText active={active} text={active?'Running · '+phaseLabel(progress):phaseLabel(progress)}/>;
}
function FlipText({text,active}:{text:string;active:boolean}){
 const [frame,setFrame]=useState({text,previous:'',sequence:0});
 if(frame.text!==text)setFrame({text,previous:frame.text,sequence:frame.sequence+1});
 return <span className={styles.flip}>
  {frame.previous&&<span key={`old-${frame.sequence}`} className={styles.outgoing} aria-hidden="true">{frame.previous}</span>}
  <span key={frame.sequence} className={styles.incoming}><span className={active?styles.shimmer:undefined}>{frame.text}</span></span>
 </span>;
}
export function MigrationSpinner({size=15}:{size?:number}){return <span className={styles.spinner} style={{width:size,height:size}} aria-hidden="true"/>}
export default function MigrationProgress({progress,spinner=true}:{progress:MigrationSnapshot;spinner?:boolean}){
 const active=!progress.retryAt&&!['succeeded','failed','needs_review'].includes(progress.state);
 const [elapsed,setElapsed]=useState(0);
 useEffect(()=>{
  if(!active)return;
  const started=Date.now();
  const timer=setInterval(()=>setElapsed(Math.floor((Date.now()-started)/1000)),1000);
  return ()=>clearInterval(timer);
 },[active,progress.id]);
 const measured=typeof progress.etaSeconds==='number'&&Number.isFinite(progress.etaSeconds)&&progress.etaSeconds>0?progress.etaSeconds:null;
 const seconds=measured;
 const estimating=active&&!['catching_up','verifying','activating','fenced','awaiting_cutover'].includes(progress.phase??'');
 const estimate=seconds===null?null:seconds<60?`~${Math.ceil(seconds)}s`:`~${Math.ceil(seconds/60)} min`;
 return <span className={styles.progress} role="status" aria-live="polite">
  {spinner&&active&&<MigrationSpinner/>}
  <FlipText text={phaseLabel(progress)} active={active}/>
  {active&&<span className={styles.eta} aria-live="off" title="ETA uses the measured copy rate. Elapsed time starts when you open this view.">{estimating&&estimate?'ETA '+estimate:(estimating?'Estimating · ':'')+elapsed+'s elapsed'}</span>}
 </span>;
}
