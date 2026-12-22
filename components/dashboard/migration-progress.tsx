"use client";

import {useState} from 'react';
import styles from './migration-progress.module.css';

export type MigrationSnapshot={id?:string;state:string;schema:string;table:string;phase?:string;imported:number;totalRows?:number|null;etaSeconds?:number|null;message?:string;currentOwner?:string};

function phaseLabel(progress:MigrationSnapshot){
 const table=`${progress.schema}.${progress.table}`;
 if(progress.state==='succeeded')return `${table} is ready`;
 if(['failed','needs_review'].includes(progress.state))return `${table} needs attention`;
 switch(progress.phase){
  case 'cleaning':return `Moving ${table} · cleaning ${progress.imported.toLocaleString()} / ${progress.totalRows??0} retired buckets`;
  case 'repairing':return `Restoring ${table} · ${progress.imported.toLocaleString()} / ${progress.totalRows??0} rows`;
  case 'rebalancing':return `Redistributing ${table} · ${progress.imported.toLocaleString()} / ${progress.totalRows??256} buckets`;
  case 'freezing':return `Securing ${table} for copying`;
  case 'copying':return `Copying ${table} · ${progress.imported.toLocaleString()}${typeof progress.totalRows==='number'?` / ${progress.totalRows.toLocaleString()}`:''} rows`;
  case 'verifying':return `Verifying ${table} rows`;
  case 'activating':return `Publishing ${table} on each shard`;
  case 'catching_up':return `Applying recent changes to ${table}`;
  case 'awaiting_cutover':return `Waiting to switch ${table} traffic`;
  case 'fenced':return `Finalizing ${table}`;
  default:return `Preparing ${table} for sharding`;
 }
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
 const active=!['succeeded','failed','needs_review'].includes(progress.state);
 const family=['repairing','rebalancing','cleaning'].includes(progress.phase??'')?progress.phase:'import';
 const identity=`${progress.id??`${progress.schema}.${progress.table}`}:${family}`;
 const measured=typeof progress.etaSeconds==='number'&&Number.isFinite(progress.etaSeconds)&&progress.etaSeconds>0?progress.etaSeconds:null;
 const [lastEstimate,setLastEstimate]=useState<{identity:string;seconds:number|null}>({identity,seconds:measured});
 if(lastEstimate.identity!==identity||measured!==null&&lastEstimate.seconds!==measured)setLastEstimate({identity,seconds:measured});
 const seconds=measured??(lastEstimate.identity===identity?lastEstimate.seconds:null);
 const estimating=active&&!['verifying','activating','fenced','awaiting_cutover'].includes(progress.phase??'');
 const estimate=seconds===null?null:seconds<60?`~${Math.ceil(seconds)}s`:`~${Math.ceil(seconds/60)} min`;
 return <span className={styles.progress} role="status" aria-live="polite">
  {spinner&&active&&<MigrationSpinner/>}
  <FlipText text={phaseLabel(progress)} active={active}/>
  {active&&<span className={styles.eta} aria-live="off" title="Estimate based on measured progress in the current phase. A dash means there are not enough samples yet, or the remaining verification time is unknown.">ETA <span>{estimating&&estimate?estimate:'—'}</span></span>}
 </span>;
}
