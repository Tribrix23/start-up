"use client";

import {useEffect,useState,type ReactNode} from 'react';
import {usePathname} from 'next/navigation';
import {dashboardLoginURL} from '@/lib/auth/navigation';

export default function DashboardSessionBoundary({userId,children}:{userId:string;children:ReactNode}){
 const pathname=usePathname();
 const [unavailable,setUnavailable]=useState(false);
 useEffect(()=>{
  const controller=new AbortController();let pending=false;
  async function verify(){
   if(pending||document.hidden||controller.signal.aborted)return;pending=true;
   try{
    const response=await fetch('/api/auth/session',{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])});
    if(response.status===401){window.location.replace(dashboardLoginURL(window.location.pathname+window.location.search));return}
    if(!response.ok)throw Error('Session verification unavailable.');
    const result=await response.json();
    if(result.user?.id!==userId){window.location.replace('/access-denied');return}
    setUnavailable(false);
   }catch{if(!controller.signal.aborted)setUnavailable(true)}finally{pending=false}
  }
  const restore=(event:PageTransitionEvent)=>{if(event.persisted)void verify()};
  window.addEventListener('focus',verify);document.addEventListener('visibilitychange',verify);window.addEventListener('pageshow',restore);
  queueMicrotask(()=>void verify());
  return()=>{controller.abort();window.removeEventListener('focus',verify);document.removeEventListener('visibilitychange',verify);window.removeEventListener('pageshow',restore)};
 },[pathname,userId]);
 if(unavailable)return <main role="alert" style={{padding:32}}><p>Your session could not be verified. Reload to try again.</p><button type="button" onClick={()=>window.location.reload()}>Reload</button></main>;
 return children;
}
