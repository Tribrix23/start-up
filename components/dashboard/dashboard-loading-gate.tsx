"use client";

import {createContext,useCallback,useContext,useEffect,useState,type ReactNode} from 'react';
import {usePathname} from 'next/navigation';
import WorkspaceLaunch from '@/components/auth/workspace-launch';

const ReadyContext=createContext<(()=>void)|null>(null);

export function DashboardReady(){
 const markReady=useContext(ReadyContext);
 useEffect(()=>{markReady?.();},[markReady]);
 return null;
}

export default function DashboardLoadingGate({children}:{children:ReactNode}){
 const pathname=usePathname();
 // The dashboard layout persists across internal navigation. Only its initial
 // cluster-list entry gets the welcome screen, including a cached route entry.
 const [entryPath]=useState(pathname);
 const [ready,setReady]=useState(false),[complete,setComplete]=useState(false);
 const markReady=useCallback(()=>setReady(true),[]);
 const finish=useCallback(()=>setComplete(true),[]);
 const showing=!complete&&entryPath===pathname&&/^\/dashboard\/[^/]+\/cluster\/?$/.test(entryPath);
 useEffect(()=>{
  if(!showing||ready)return;
  // A missing readiness marker (for example a not-found response) must never
  // leave the user trapped behind the welcome screen.
  const timeout=window.setTimeout(markReady,12000);
  return()=>window.clearTimeout(timeout);
 },[showing,ready,markReady]);
 return <ReadyContext.Provider value={markReady}>
  <div hidden={showing} inert={showing}>{children}</div>
  {showing&&<WorkspaceLaunch ready={ready} onComplete={finish}/>}
 </ReadyContext.Provider>;
}
