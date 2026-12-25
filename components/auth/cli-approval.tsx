"use client";

import {useState} from 'react';
import styles from './cli-approval.module.css';

export default function CliApproval({code,email}:{code:string;email:string}){
 const [busy,setBusy]=useState(false),[result,setResult]=useState(''),[error,setError]=useState('');
 async function approve(allow:boolean){
  if(busy)return;setBusy(true);setError('');
  try{
   const response=await fetch('/api/cli/auth/approve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,approve:allow})});
   const data=await response.json();if(!response.ok)throw Error(data.error||'Could not approve CLI sign-in.');setResult(data.status);
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 return <main className={styles.main}><section className={styles.card} aria-labelledby="cli-title">
  <span className={styles.eyebrow}>POLLYBASE CLI</span><h1 id="cli-title">Approve CLI sign-in</h1>
  <p>Signed in as <strong>{email}</strong>. GitHub accounts do not need an account password for this connection.</p>
  <div className={styles.code}>{code.slice(0,6)}–{code.slice(6)}</div>
  {result?<p role="status">{result==='approved'?'Approved. Return to your terminal to continue.':'Denied. This CLI request cannot sign in.'}</p>:<>
   <p>Check that this code matches your terminal. Approve only a command you started.</p>
   <p>This grants ten minutes of access to list and create clusters and connect using the cluster password. The CLI keeps this access in memory and revokes it when finished.</p>
   {error&&<p className={styles.error} role="alert">{error}</p>}
   <div className={styles.actions}><button disabled={busy} onClick={()=>approve(false)}>Deny</button><button className={styles.primary} disabled={busy} onClick={()=>approve(true)}>{busy?'Saving…':'Approve CLI'}</button></div>
  </>}
 </section></main>;
}
