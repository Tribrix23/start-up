"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { DotsThree, TreeStructure } from '@phosphor-icons/react';
import { workspacePath, type ClusterDraft } from '@/lib/dashboard/cluster-config';
import styles from './cluster-dashboard.module.css';
import skeleton from './dashboard-skeleton.module.css';

export default function ClusterCard({cluster,userId,onDelete,databaseCount}:{cluster:ClusterDraft & {id?:string};userId:string;onDelete:(id:string)=>void;databaseCount?:number|null}) {
  const titleId=useId(), helpId=useId(), inputId=useId();
  const confirmationInput=useRef<HTMLInputElement>(null);
  const menu=useRef<HTMLDetailsElement>(null), dropdown=useRef<HTMLDivElement>(null), dialog=useRef<HTMLDialogElement>(null), trigger=useRef<HTMLElement>(null);
  const animations=useRef(new Map<HTMLElement,Animation>());
  const [confirmation,setConfirmation]=useState(''), [busy,setBusy]=useState(false), [error,setError]=useState('');

  const animate=useCallback(async (element:HTMLElement|null, opening:boolean) => {
    if (!element) return false;
    const running=animations.current.get(element);
    const current=running ? getComputedStyle(element) : null;
    const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const from={opacity:current?.opacity ?? (opening?'0':'1'), transform:reduce?'none':current?.transform ?? (opening?'translateY(-4px) scale(.97)':'translateY(0) scale(1)')};
    running?.cancel();
    element.dataset.closing=String(!opening);
    const animation=element.animate([from,{opacity:opening?1:0,transform:reduce?'none':opening?'translateY(0) scale(1)':'translateY(-4px) scale(.97)'}],{duration:reduce?160:opening?200:160,easing:'cubic-bezier(0.23, 1, 0.32, 1)',fill:'both'});
    animations.current.set(element,animation);
    try {await animation.finished;} catch {return false;}
    if(animations.current.get(element)!==animation)return false;
    return true;
  }, []);
  const closeMenu=useCallback(async () => {
    if(!menu.current?.open)return;
    if(await animate(dropdown.current,false)) {if(menu.current)menu.current.open=false;}
  }, [animate]);
  function toggleMenu() {
    if(menu.current?.open&&dropdown.current?.dataset.closing!=='true'){void closeMenu();return;}
    if(menu.current)menu.current.open=true;
    void animate(dropdown.current,true);
  }
  async function closePopup() {
    if(await animate(dialog.current,false))dialog.current?.close();
  }
  function showPopup() {
    void closeMenu();setError('');setConfirmation('');
    dialog.current?.showModal();void animate(dialog.current,true);confirmationInput.current?.focus();
  }
  useEffect(()=>{
    const active=animations.current;
    const outside=(event:PointerEvent)=>{if(menu.current?.open&&!menu.current.contains(event.target as Node))void closeMenu();};
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&menu.current?.open){void closeMenu();trigger.current?.focus();}};
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);for(const animation of active.values())animation.cancel();};
  },[closeMenu]);

  async function remove(){
    if(!cluster.id||busy||confirmation!==cluster.name)return;
    setBusy(true);setError('');
    try{
      const response=await dashboardFetch(`/api/clusters/${cluster.id}`,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmation})});
      const result=await response.json();if(!response.ok)throw new Error(result.error||'Could not delete cluster.');
      await closePopup();onDelete(cluster.id);
    }catch(e){setError(e instanceof Error?e.message:'Could not delete cluster.');}
    finally{setBusy(false);}
  }
  return <article className={styles.clusterCard}>
    <Link className={styles.cardMain} href={workspacePath(userId,cluster.id??cluster.name)}><span className={styles.clusterIcon}><TreeStructure size={21}/></span><div><h2 title={cluster.name}>{cluster.name}</h2><p>{cluster.plan} Plan · {databaseCount===undefined?<span role="status" aria-label="Loading database count" className={`${skeleton.block} ${skeleton.count}`}/>:databaseCount===null?'Count unavailable':`${databaseCount} ${databaseCount===1?'database':'databases'}`}</p></div></Link>
    <details className={styles.cardActions} ref={menu}>
      <summary ref={node=>{trigger.current=node;}} aria-label={`Actions for ${cluster.name}`} onClick={event=>{event.preventDefault();toggleMenu();}}><DotsThree size={22} weight="bold"/></summary>
      <div ref={dropdown} className={styles.cardDropdown}>
        <Link href={workspacePath(userId,cluster.id??cluster.name)} onClick={()=>void closeMenu()}>Open cluster</Link>
        <Link href={workspacePath(userId,cluster.id??cluster.name,'settings')} onClick={()=>void closeMenu()}>Settings</Link>
        <button type="button" className={styles.deleteAction} disabled={!cluster.id} onClick={showPopup}>Delete cluster</button>
      </div>
    </details>
    <dialog ref={dialog} className={styles.deleteDialog} aria-labelledby={titleId} aria-describedby={helpId} onCancel={event=>{event.preventDefault();if(!busy)void closePopup();}} onClose={()=>trigger.current?.focus()}>
      <h2 id={titleId}>Delete {cluster.name}?</h2>
      <p id={helpId}>This permanently deletes its saved configuration, blueprint nodes, and CLI registrations. Connected provider databases are not deleted.</p>
      <label className={styles.confirmLabel} htmlFor={inputId}>Type <strong>{cluster.name}</strong> to confirm</label>
      <input ref={confirmationInput} id={inputId} className={styles.confirmInput} value={confirmation} onChange={event=>{setConfirmation(event.target.value);setError('');}} autoComplete="off" spellCheck={false} disabled={busy}/>
      {error&&<p role="alert">{error}</p>}
      <footer><button type="button" disabled={busy} onClick={()=>void closePopup()}>Cancel</button><button type="button" className={styles.deleteAction} disabled={busy||confirmation!==cluster.name} onClick={()=>void remove()}>{busy?'Deleting…':'Delete cluster'}</button></footer>
    </dialog>
  </article>;
}
