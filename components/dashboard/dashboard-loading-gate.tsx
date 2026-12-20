"use client";
import {createContext,useCallback,useContext,useEffect,useState,type ReactNode} from 'react';
import WorkspaceLaunch from '../auth/workspace-launch';
const ReadyContext=createContext<()=>void>(()=>{});
export function DashboardReady(){const ready=useContext(ReadyContext);useEffect(()=>{ready();},[ready]);return null;}
export default function DashboardLoadingGate({children}:{children:ReactNode}){
 const [ready,setReady]=useState(false),[complete,setComplete]=useState(false);
 const reportReady=useCallback(()=>setReady(true),[]),finish=useCallback(()=>setComplete(true),[]);
 return <ReadyContext value={reportReady}>{children}{!complete&&<WorkspaceLaunch ready={ready} onComplete={finish}/>}</ReadyContext>;
}
