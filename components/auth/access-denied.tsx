"use client";

import {useEffect,useRef,useState} from 'react';
import {LockKey} from '@phosphor-icons/react';
import Brand from '@/components/brand/polybase-brand';
import styles from './access-denied.module.css';

export default function AccessDenied({destination}:{destination:string}){
 const button=useRef<HTMLButtonElement>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const [closing,setClosing]=useState(false);
 useEffect(()=>{button.current?.focus();return()=>{if(timer.current)clearTimeout(timer.current)}},[]);
 function acknowledge(){
  if(closing)return;setClosing(true);
  timer.current=setTimeout(()=>window.location.replace(destination),matchMedia('(prefers-reduced-motion: reduce)').matches?0:180);
 }
 return <main className={styles.page}>
  <div className={styles.brand}><Brand/></div>
  <div className={`${styles.overlay} ${closing?styles.closing:''}`}>
   <section role="alertdialog" aria-modal="true" aria-labelledby="access-denied-title" aria-describedby="access-denied-description" className={styles.dialog} onKeyDown={event=>{if(event.key==='Tab'){event.preventDefault();button.current?.focus()}if(event.key==='Escape')acknowledge()}}>
    <span className={styles.icon}><LockKey size={24}/></span>
    <h1 id="access-denied-title">You’re not authorized</h1>
    <p id="access-denied-description">You are not authorized to access this workspace with your current account.</p>
    <button ref={button} type="button" disabled={closing} onClick={acknowledge}>OK</button>
   </section>
  </div>
 </main>;
}
