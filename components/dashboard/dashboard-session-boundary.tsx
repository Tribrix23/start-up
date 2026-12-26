"use client";

import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import WorkspaceLaunch from '@/components/auth/workspace-launch';
import {usePathname} from 'next/navigation';
import {dashboardLoginURL} from '@/lib/auth/navigation';

export default function DashboardSessionBoundary({userId,children}:{userId:string;children:ReactNode}){
 const pathname=usePathname();
 const [unavailable,setUnavailable]=useState(false);
 const [attempt,retry]=useState(0);
 const blocker=useRef<HTMLDialogElement>(null);
 useLayoutEffect(()=>{
  const dialog=blocker.current;
  if(!dialog)return;
  dialog.showModal();
  return ()=>dialog.close();
 },[unavailable]);
 useEffect(()=>{
  const controller=new AbortController();let pending=false;
  let timer:number|undefined, failures=0;
  async function verify(){
   if(pending||document.hidden||controller.signal.aborted)return;pending=true;
   window.clearTimeout(timer);
   try{
    const response=await fetch('/api/auth/session',{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])});
    if(controller.signal.aborted)return;
    if(response.status===401){window.location.replace(dashboardLoginURL(window.location.pathname+window.location.search));return}
    if(response.status===403){window.location.replace('/access-denied');return}
    if(!response.ok)throw Error('Session verification unavailable.');
    const result=await response.json();
    if(controller.signal.aborted)return;
    if(!result?.user?.id)throw Error('Incomplete session response.');
    if(result.user?.id!==userId){window.location.replace('/access-denied');return}
    failures=0;
    setUnavailable(false);
   }catch{
    if(controller.signal.aborted)return;
    setUnavailable(true);
    const delay=Math.min(30000,750*2**Math.min(failures++,6));
    timer=window.setTimeout(verify,delay);
   }finally{pending=false}
  }
  const restore=(event:PageTransitionEvent)=>{if(event.persisted)void verify()};
  window.addEventListener('focus',verify);document.addEventListener('visibilitychange',verify);window.addEventListener('pageshow',restore);
  window.addEventListener('online',verify);
  queueMicrotask(()=>void verify());
  return()=>{controller.abort();window.clearTimeout(timer);window.removeEventListener('online',verify);window.removeEventListener('focus',verify);document.removeEventListener('visibilitychange',verify);window.removeEventListener('pageshow',restore)};
 },[pathname,userId,attempt]);
 return <>{children}{unavailable&&<dialog ref={blocker} aria-label="Reconnecting to Pollybase" onCancel={event=>event.preventDefault()} className="fixed inset-0 m-0 block h-dvh max-h-none w-full max-w-none border-0 bg-transparent p-0 backdrop:bg-transparent">
  <WorkspaceLaunch onRetry={()=>retry(value=>value+1)}/>
 </dialog>}</>;
}
