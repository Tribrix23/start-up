"use client";
import {useSyncExternalStore} from "react";
import {usePathname} from 'next/navigation';
import ClusterKeyLoading from './cluster-key-loading';
import ClusterOverviewSkeleton from "./cluster-overview-skeleton";
import styles from "./dashboard-skeleton.module.css";
const subscribe=(notify:()=>void)=>{window.addEventListener('popstate',notify);return()=>window.removeEventListener('popstate',notify)};
export default function DashboardRouteSkeleton(){
 const pathname=usePathname();
 const search=useSyncExternalStore(subscribe,()=>window.location.search,()=>null);
 const params=new URLSearchParams(search??'');
 const view=params.get('')??params.get('view');
 if(pathname?.endsWith('/keys/new'))return <ClusterKeyLoading/>;
 if(search!==null&&view==='home')return <ClusterOverviewSkeleton/>;
 const data=view==='data',option=params.get('option')??'explorer';
 return <div className={styles.workspaceLoading} role="status" aria-busy="true" aria-label={data?'Loading data workspace':'Loading workspace'} data-loading={data?'data-'+option:'workspace'}>
  <div className={styles.identity} aria-hidden="true"><span className={styles.block+' '+styles.title}/><span className={styles.block+' '+styles.subtitle}/></div>
  {data&&<div className={styles.loadingTabs}>{['Explorer','SQL','Schema'].map(label=><span key={label} data-active={label.toLowerCase()===option}>{label}</span>)}</div>}
  <div className={styles.loadingWorkspacePanel} aria-hidden="true">
   {(!data||option!=='schema')&&<div className={styles.loadingSidebar}>{[0,1,2,3].map(i=><span key={i} className={styles.block+' '+styles.line}/>)}</div>}
   <div className={styles.loadingWorkspaceContent}>{Array.from({length:data&&option==='schema'?3:12},(_,i)=><span key={i} className={styles.block+' '+styles.line}/>)}</div>
  </div>
 </div>;
}
