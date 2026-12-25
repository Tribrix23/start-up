"use client";

import {useCallback,useEffect,useId,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {ArrowsClockwise} from '@phosphor-icons/react';
import styles from './connect-database-page.module.css';
import {rememberDatabaseNotice} from '@/lib/clusters/database-notice';

type Storage={region?:string;regionLabel?:string;configured:boolean;limitBytes:number;backupUsedBytes:number;databaseAllocatedBytes:number;availableBytes:number;minimumBytes:number;};
const megabyte=1_000_000;
async function readStorage(endpoint:string,signal?:AbortSignal):Promise<Storage>{
 const response=await fetch(endpoint,{cache:'no-store',signal});const result=await response.json();
 if(!response.ok)throw Error(result.error??'Could not load your shared storage allowance.');return result;
}
export function storageLabel(bytes:number){return bytes>=1_000_000_000?`${Number((bytes/1_000_000_000).toFixed(2))} GB`:`${Number((bytes/megabyte).toFixed(2))} MB`;}

export default function ManagedDatabaseForm({clusterId,databasesHref}:{clusterId:string;databasesHref:string}){
 const id=useId();
 const router=useRouter();
 const [storage,setStorage]=useState<Storage|null>(null),[selectedMB,setSelectedMB]=useState<number|null>(null);
 const [partitionName,setPartitionName]=useState('');
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const endpoint=`/api/clusters/${clusterId}/managed-databases`;
 const load=useCallback(async(signal?:AbortSignal)=>{
  setStorage(await readStorage(endpoint,signal));
 },[endpoint]);
 useEffect(()=>{const controller=new AbortController();void readStorage(endpoint,controller.signal).then(setStorage).catch(e=>{if(e.name!=='AbortError')setError(e.message)});return()=>controller.abort()},[endpoint]);
 async function refresh(){setLoading(true);setError('');try{await load()}catch(e){setError((e as Error).message)}finally{setLoading(false)}}
 const maximumMB=Math.max(0,Math.floor((storage?.availableBytes??0)/megabyte));
 const minimumMB=Math.ceil((storage?.minimumBytes??megabyte)/megabyte);
 const allocationMB=maximumMB>=minimumMB?Math.min(maximumMB,Math.max(minimumMB,selectedMB??maximumMB)):0;
 async function create(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();if(busy||!storage?.configured||!allocationMB)return;
  const form=event.currentTarget;const name=String(new FormData(form).get('name')??'');setBusy(true);setError('');
  try{
   const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,capacityBytes:allocationMB*megabyte})});
   const result=await response.json();if(!response.ok)throw Error(result.error??'Could not request your database.');
   rememberDatabaseNotice(clusterId,result.state==='provisioning'?'provisioning':'created',name);
   router.push(databasesHref);router.refresh();
  }catch(e){setError((e as Error).message);try{await load()}catch{/* Preserve the action error. */}}finally{setBusy(false)}
 }

 return <div className={styles.managed}>
  <form className={styles.details} onSubmit={event=>void create(event)} aria-busy={busy}>
   <div className={styles.fields}>
    <h2>2. PollyDB partition</h2>
    <p>Create a named PollyDB storage partition using your shared plan allowance.</p>
    <label key="cluster-region">Region<input key="cluster-region" readOnly aria-label="Inherited cluster region" value={storage?.regionLabel||storage?.region||'Discovering cluster region…'}/></label><p>Inherited from this cluster.</p>
    <label key="partition-name">Partition name<input key="partition-name" name="name" value={partitionName} onChange={event=>setPartitionName(event.target.value)} required maxLength={63} disabled={busy} placeholder="e.g. app-primary" autoComplete="off"/></label>
    {storage?<>
     <div className={styles.storageSummary}><span>Plan storage<strong>{storageLabel(storage.limitBytes)}</strong></span><span>Backups used<strong>{storageLabel(storage.backupUsedBytes)}</strong></span><span>Partition allocations<strong>{storageLabel(storage.databaseAllocatedBytes)}</strong></span></div>
     <div className={styles.storageHeading}><label htmlFor={id+'-storage'}>Partition size</label><output htmlFor={id+'-storage'}>{storageLabel(allocationMB*megabyte)}</output></div>
     <input className={styles.storageSlider} id={id+'-storage'} name="storage" type="range" min={allocationMB?minimumMB:0} max={maximumMB} step={1} value={allocationMB} disabled={busy||!allocationMB} onChange={event=>setSelectedMB(Number(event.target.value))} aria-valuetext={storageLabel(allocationMB*megabyte)} aria-describedby={id+'-storage-help'}/>
     <div className={styles.storageScale}><span>{allocationMB?storageLabel(minimumMB*megabyte):'0 MB'}</span><span>{storageLabel(maximumMB*megabyte)} available</span></div>
     <p id={id+'-storage-help'}>Your available storage is shared across private backups and Pollybase databases.</p>
     {!allocationMB&&<p role="status">At least {storageLabel(minimumMB*megabyte)} is needed. Remove a backup, release a database allocation, or upgrade your plan.</p>}
    </>:<p role="status">Loading shared storage allowance…</p>}
   </div>
   <footer><button type="button" onClick={()=>void refresh()} disabled={loading||busy}><ArrowsClockwise size={16} className={loading?styles.refreshing:undefined}/>Refresh allowance</button><div><Link href={databasesHref}>Cancel</Link><button className={styles.primary} type="submit" disabled={busy||!storage?.configured||!allocationMB}>{busy?'Working…':'Create partition'}</button></div></footer>
  </form>
  {error&&<p role="alert" className={styles.managedError}>{error}</p>}
 </div>;
}
