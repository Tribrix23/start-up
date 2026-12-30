"use client";
import {useSyncExternalStore, type ReactNode} from "react";
import {workspaceNavigation} from "./workspace-navigation";
import directory from "./cluster-dashboard.module.css";
import workspace from "./cluster-workspace.module.css";
import {usePathname} from 'next/navigation';
import ClusterKeyLoading from './cluster-key-loading';
import ClusterOverviewSkeleton from "./cluster-overview-skeleton";
import styles from "./dashboard-skeleton.module.css";
const subscribe=(notify:()=>void)=>{window.addEventListener('popstate',notify);return()=>window.removeEventListener('popstate',notify)};

function ClusterDirectorySkeleton({count}: {count: number}) {
  return <main className={directory.main+" "+directory.directoryMain} role="status" aria-busy="true" aria-label="Loading clusters" data-loading="cluster-directory">
    <div className={directory.directory} aria-hidden="true">
      <span className={styles.block+" "+styles.title}/>
      <div className={directory.directoryToolbar}>
        <span className={directory.clusterSearch+" "+styles.block+" "+styles.search}/>
        <div className={directory.directoryActions}>
          <span className={styles.block+" "+styles.action}/>
          <span className={styles.block+" "+styles.action}/>
        </div>
      </div>
      <div className={directory.clusterGrid}>
        {Array.from({length:count},(_,i)=><div key={i} className={directory.clusterCard}>
          <span className={styles.block+" "+styles.clusterIcon}/>
          <div className={styles.lines}>
            <span className={styles.block+" "+styles.line}/>
            <span className={styles.block+" "+styles.shortLine}/>
          </div>
        </div>)}
      </div>
      <section className={directory.blueprints}>
        <span className={styles.block+" "+styles.blueprintHeading}/>
        <div>{[0,1,2].map(i=><div key={i} className={styles.panel+" "+styles.blueprint}>
          <span className={styles.block+" "+styles.shortLine}/>
          <span className={styles.block+" "+styles.line}/>
          <span className={styles.block+" "+styles.line}/>
        </div>)}</div>
      </section>
    </div>
  </main>;
}

function WorkspaceFrame({open,children}:{open:boolean;children:ReactNode}) {
  return <div className={workspace.shell}>
    <div className={workspace.mobileToggle} aria-hidden="true">
      <span className={styles.block+" "+styles.navIcon}/><span className={styles.block+" "+styles.navLabel}/>
    </div>
    <aside className={workspace.sidebar+(open?" "+workspace.sidebarExpanded:"")} data-sidebar-behavior={open?"Open":undefined} data-loading="workspace-sidebar" aria-hidden="true">
      <nav>{workspaceNavigation.map((item,i)=>{
        const settings=item.id==="settings";
        const groupStart=item.group && item.group!==workspaceNavigation[i-1]?.group;
        return <div key={item.id} className={settings?workspace.settingsNav:undefined}>
          {groupStart&&!settings&&<span className={workspace.group}><span className={styles.block+" "+styles.shortLine}/></span>}
          <div className={styles.navRow}>
            <span className={styles.block+" "+styles.navIcon}/>
            <span className={styles.block+" "+styles.navLabel}/>
          </div>
        </div>;
      })}</nav>
    </aside>
    <div className={workspace.main}>{children}</div>
  </div>;
}

type Props = {sidebarOpen?:boolean;clusterCount?:number};

export default function DashboardRouteSkeleton({sidebarOpen=false,clusterCount=3}:Props){
 const pathname=usePathname()?.replace(/\/$/,'');
 const search=useSyncExternalStore(subscribe,()=>window.location.search,()=>null);
 const params=new URLSearchParams(search??'');
 const view=params.get('')??params.get('view');
 if(pathname?.endsWith('/keys/new'))return <ClusterKeyLoading/>;
 if(pathname?.endsWith('/cluster'))return <ClusterDirectorySkeleton count={clusterCount}/>;
 if(!pathname?.endsWith('/workspace'))return <div className={workspace.main}><WorkspacePanel data={false} option=""/></div>;
 return <WorkspaceFrame open={sidebarOpen}>
   {!view||view==='home'?<ClusterOverviewSkeleton/>:<WorkspacePanel data={view==='data'} option={params.get('option')??'explorer'}/>}
 </WorkspaceFrame>;
}

function WorkspacePanel({data,option}:{data:boolean;option:string}){
 return <div className={styles.workspaceLoading} role="status" aria-busy="true" aria-label={data?'Loading data workspace':'Loading workspace'} data-loading={data?'data-'+option:'workspace'}>
  <div className={styles.identity} aria-hidden="true"><span className={styles.block+' '+styles.title}/><span className={styles.block+' '+styles.subtitle}/></div>
  {data&&<div className={styles.loadingTabs}>{['Explorer','SQL','Schema'].map(label=><span key={label} data-active={label.toLowerCase()===option}>{label}</span>)}</div>}
  <div className={styles.loadingWorkspacePanel} aria-hidden="true">
   {(!data||option!=='schema')&&<div className={styles.loadingSidebar}>{[0,1,2,3].map(i=><span key={i} className={styles.block+' '+styles.line}/>)}</div>}
   <div className={styles.loadingWorkspaceContent}>{Array.from({length:data&&option==='schema'?3:12},(_,i)=><span key={i} className={styles.block+' '+styles.line}/>)}</div>
  </div>
 </div>;
}
