"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";
import {useEffect,useEffectEvent,useId} from "react";
import {Toaster} from "sonner";
import {toast} from "@/lib/notifications/toast";
import styles from "./cascade-progress.module.css";
type Job={id:string;mode:string;state:string;progress:number;total:number;error:string;records:number;created:string};
export default function CascadeProgress({cluster,onComplete}:{cluster:string;onComplete:()=>void}){
 const id=useId(),complete=useEffectEvent(onComplete);
 useEffect(()=>{
  let closed=false,initialized=false,pending=false,active=false,timer:ReturnType<typeof setTimeout>;
  const last=new Map<string,Job>();
  const seen=new Map<string,string>(),ctrl=new AbortController();
  async function poll(){
   if(closed||pending)return;
   clearTimeout(timer);
   if(document.hidden||!navigator.onLine){timer=setTimeout(poll,10000);return}
   pending=true;
   try{
    const response=await dashboardFetch('/api/clusters/'+cluster+'/cascades',{cache:'no-store',signal:ctrl.signal});
    if(!response.ok)throw Error('Status unavailable');
    const jobs:Job[]=await response.json();if(closed)return;
    active=jobs.some(job=>job.state!=='succeeded'&&job.state!=='failed');
    for(const job of jobs){
     last.set(job.id,job);
     const terminal=job.state==='succeeded'||job.state==='failed',prior=seen.get(job.id),toastId=id+job.id;
     if(terminal){
      if(prior!==job.state&&(prior!==undefined||initialized||Date.parse(job.created)>Date.now()-60000)){
       if(job.state==='succeeded'){toast.success('Cascade completed',{id:toastId,toasterId:id,description:job.records+' versioned records · '+job.total+' databases',duration:5000});complete()}
       else toast.error('Cascade failed',{id:toastId,toasterId:id,description:job.error||'No changes were committed.',duration:10000});
      }
     }else{
      toast.loading(job.mode==='atomic'?'Coordinating atomic cascade':job.mode==='background'?'Background cascade in progress':'Coordinating referenced records',{id:toastId,toasterId:id,description:job.progress+' of '+job.total+' databases · '+(job.error||job.state),duration:Infinity});
     }
     seen.set(job.id,job.state);
    }
    initialized=true;
    }catch{
    if(!closed)for(const job of last.values())if(job.state!=="succeeded"&&job.state!=="failed")toast.loading('Reconnecting to cascade status',{id:id+job.id,toasterId:id,description:'The operation may still be running. Its status will refresh when the connection returns.',duration:Infinity});
   }finally{pending=false}
   if(!closed)timer=setTimeout(poll,active?1500:5000);
  }
  void poll();
  const resume=()=>{if(!document.hidden)void poll()};
  document.addEventListener('visibilitychange',resume);window.addEventListener('online',resume);
  return ()=>{closed=true;ctrl.abort();clearTimeout(timer);document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume);for(const key of seen.keys())toast.dismiss(id+key)};
 },[cluster,id]);
 return <Toaster id={id} position="top-right" className={styles.toaster} visibleToasts={2} closeButton swipeDirections={[]} toastOptions={{unstyled:true,classNames:{toast:styles.notice,title:styles.title,description:styles.description,closeButton:styles.close}}}/>;
}
