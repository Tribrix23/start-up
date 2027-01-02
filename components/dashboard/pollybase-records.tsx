"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";

import {useCallback,useEffect,useState} from 'react';
import styles from './connect-database-page.module.css';

type RecordValue={key:string;document:Record<string,unknown>};
async function readRecords(endpoint:string,signal?:AbortSignal):Promise<{records:RecordValue[];next:string}>{
 const response=await dashboardFetch(endpoint,{cache:'no-store',signal});const result=await response.json();if(!response.ok)throw Error(result.error??'Could not load records.');return result;
}
export default function PollybaseRecords({clusterId,databaseId,name,onChange}:{clusterId:string;databaseId:string;name:string;onChange:()=>Promise<void>}){
 const endpoint=`/api/clusters/${clusterId}/managed-databases/${databaseId}/records`;
 const [records,setRecords]=useState<RecordValue[]>([]),[key,setKey]=useState(''),[document,setDocument]=useState('{\n  \n}'),[error,setError]=useState(''),[busy,setBusy]=useState(false),[confirm,setConfirm]=useState(''),[next,setNext]=useState(''),[cursor,setCursor]=useState(''),[loadedPage,setLoadedPage]=useState<string|null>(null);
 const load=useCallback(async(signal?:AbortSignal)=>{
  const result=await readRecords(endpoint+'?after='+encodeURIComponent(cursor),signal);setRecords(result.records);setNext(result.next);
 },[endpoint,cursor]);
 useEffect(()=>{const controller=new AbortController();void readRecords(endpoint+'?after='+encodeURIComponent(cursor),controller.signal).then(result=>{setRecords(result.records);setNext(result.next);setLoadedPage(cursor)}).catch(e=>{if(e.name!=='AbortError'){setError(e.message);setLoadedPage(cursor)}});return()=>controller.abort()},[endpoint,cursor]);
 async function save(event:React.FormEvent){
  event.preventDefault();if(busy)return;setError('');let value;
  try{value=JSON.parse(document);if(!value||Array.isArray(value)||typeof value!=='object')throw Error('Provide a JSON object.')}catch{setError('Enter a valid JSON object.');return}
  setBusy(true);
  try{const response=await dashboardFetch(endpoint+'/'+encodeURIComponent(key),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({document:value})});const result=await response.json();if(!response.ok)throw Error(result.error??'Could not save record.');await load();await onChange()}catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 async function remove(recordKey:string){if(busy)return;setBusy(true);setError('');try{const response=await dashboardFetch(endpoint+'/'+encodeURIComponent(recordKey),{method:'DELETE'});const result=await response.json();if(!response.ok)throw Error(result.error??'Could not delete record.');setConfirm('');await load();await onChange()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <section className={styles.recordEditor} aria-label={name+' records'}><header><h2>{name} records</h2><p>Save JSON objects by key. Saving an existing key replaces its document. View this database’s <code>public.records</code> table in Data Workspace.</p></header>
  <form onSubmit={event=>void save(event)}><label>Record key<input required maxLength={100} pattern="[a-zA-Z0-9_-]+" value={key} onChange={event=>setKey(event.target.value)} placeholder="e.g. customer_123" disabled={busy}/></label><label>JSON document<textarea required value={document} onChange={event=>setDocument(event.target.value)} rows={6} disabled={busy} spellCheck={false}/></label><button type="submit" disabled={busy} className={styles.recordSave}>{busy?'Working…':'Save record'}</button></form>
  {error&&<p role="alert" className={styles.managedError}>{error}</p>}
  <div className={styles.recordsList} aria-busy={loadedPage!==cursor}>{loadedPage!==cursor?<p role="status">Loading records…</p>:records.length?records.map(record=><article key={record.key}><div><strong>{record.key}</strong><button type="button" disabled={busy} onClick={()=>{setKey(record.key);setDocument(JSON.stringify(record.document,null,2))}}>Edit</button><button type="button" disabled={busy} onClick={()=>confirm===record.key?void remove(record.key):setConfirm(record.key)}>{confirm===record.key?'Confirm delete':'Delete'}</button>{confirm===record.key&&<button type="button" onClick={()=>setConfirm('')}>Cancel</button>}</div><pre>{JSON.stringify(record.document,null,2).slice(0,1000)}</pre></article>):<p>No records on this page.</p>}</div>
  <div className={styles.recordPagination}>{cursor&&<button type="button" disabled={busy} onClick={()=>setCursor('')}>First page</button>}{next&&<button type="button" disabled={busy} onClick={()=>setCursor(next)}>Next page</button>}</div>
 </section>;
}
