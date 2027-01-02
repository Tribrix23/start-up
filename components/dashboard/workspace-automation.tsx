"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {Trash,Lightning,Plus,X,Play,Pause,CheckCircle,WarningCircle,Clock} from '@phosphor-icons/react';
import type {RegisteredDatabase} from '@/lib/clusters/database-overview';
import {policyDatabaseIDs,type TopologyGraph} from '@/lib/clusters/topology';
import WorkspaceTabs from './workspace-tabs';
import base from './workspace-policies.module.css';
import styles from './workspace-automation.module.css';

const triggers=[
 {value:'policy.activity',label:'Any relevant policy or database change',description:'Check after the policy configuration, a member’s recorded status, or its connection settings change.'},
 {value:'policy.changed',label:'Policy configuration changed',description:'Check after settings or database membership change. Moving cards on the canvas does not trigger a run.'},
 {value:'database.status_changed',label:'Member database status changed',description:'Check when Pollybase records a different connection status for a database in this policy.'},
 {value:'database.connection_changed',label:'Member connection settings changed',description:'Check after a member’s connection credentials, host, database or provider are updated.'},
];
const triggerLabel=(value:string)=>value==='manual'?'Manual check':value==='legacy'?'Earlier run':triggers.find(trigger=>trigger.value===value)?.label??'Policy event';
type Rule={id:string;name:string;policyId:string;triggerType:string;queuedRuns:number;enabled:boolean;running:boolean};
type Run={id:string;ruleId:string|null;name:string;status:'queued'|'running'|'succeeded'|'failed'|'stopped';summary:string;triggerType:string;event:string;queuedAt:string;startedAt:string;finishedAt:string|null};
export default function WorkspaceAutomation({clusterId,databases,databasesHref,topologyHref}:{clusterId:string;databases:RegisteredDatabase[]|null;databasesHref:string;topologyHref:string}){
 const [rules,setRules]=useState<Rule[]>([]),[runs,setRuns]=useState<Run[]>([]),[graph,setGraph]=useState<TopologyGraph|null>(null),[loaded,setLoaded]=useState(false),[error,setError]=useState(''),[editorError,setEditorError]=useState(''),[loadError,setLoadError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [name,setName]=useState(''),[policy,setPolicy]=useState(''),[triggerType,setTriggerType]=useState('policy.activity');
 const confirmation=useRef<HTMLDialogElement>(null);
 const [target,setTarget]=useState<Rule|null>(null);
 const [deleteError,setDeleteError]=useState('');
 const editor=useRef<HTMLDialogElement>(null),mutation=useRef(false);
 const policies=graph?.edges.filter(edge=>!edge.draft&&policyDatabaseIDs(edge).length>=2&&policyDatabaseIDs(edge).every(id=>databases?.some(node=>node.id===id&&node.adapter!=='mongo')))??[];
 const hasDatabases=!!databases?.length;
 useEffect(()=>{const controller=new AbortController();let running=false;
  async function load(){if(running||mutation.current||document.hidden)return;running=true;try{const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(10000)]);const [a,b]=await Promise.all([dashboardFetch(`/api/clusters/${clusterId}/automations`,{cache:'no-store',signal}),dashboardFetch(`/api/clusters/${clusterId}/topology`,{cache:'no-store',signal})]);const [state,topology]=await Promise.all([a.json(),b.json()]);if(!a.ok||!b.ok)throw Error(state.error||topology.error||'Could not load automations.');if(!mutation.current){setRules(state.rules);setRuns(state.runs);setGraph(topology);setLoaded(true);setLoadError('');}}catch(reason){if(!controller.signal.aborted)setLoadError((reason as Error).message);}finally{running=false}}
  void load();const timer=setInterval(()=>void load(),5000);return()=>{controller.abort();clearInterval(timer)};
 },[clusterId]);
 function configure(){setName('Policy health check');setPolicy(policies[0]?.id??'');setTriggerType('policy.activity');setError('');setEditorError('');editor.current?.showModal();}
 async function mutate(path:string,method:string,body:unknown){if(mutation.current)return false;mutation.current=true;setBusy(true);setError('');setEditorError('');setNotice('');try{const response=await dashboardFetch(`/api/clusters/${clusterId}/automations${path}`,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});const data=await response.json();if(!response.ok)throw Error(data.error||'Could not save automation.');const refreshed=await dashboardFetch(`/api/clusters/${clusterId}/automations`,{cache:'no-store'});if(!refreshed.ok)throw Error('Saved. Refresh to check automation status.');const state=await refreshed.json();setRules(state.rules);setRuns(state.runs);return true}catch(reason){const reportError=path===''?setEditorError:setError;reportError((reason as Error).message);return false}finally{mutation.current=false;setBusy(false)}}
 async function deleteRule(){
   if(!target || mutation.current)return;
   mutation.current=true;
   setBusy(true);
   setDeleteError('');
   try {
     const response=await dashboardFetch(`/api/clusters/${clusterId}/automations/${target.id}`,{method:'DELETE',signal:AbortSignal.timeout(12000)});
     if(!response.ok)throw Error((await response.json()).error || 'Could not delete rule.');
     setRules(current=>current.filter(rule=>rule.id!==target.id));
     setRuns(current=>current.map(run=>run.ruleId===target.id?{...run,ruleId:null,...(run.status==='queued'?{status:'stopped' as const,summary:'Rule deleted before this queued check started.'}:{})}:run));
     setNotice('Automation rule deleted. Execution history retained.');
     confirmation.current?.close();
   } catch(reason) {
     setDeleteError((reason as Error).message);
   } finally {
     mutation.current=false;
     setBusy(false);
   }
 }
 const loadingView=<div className={styles.loading} role="status" aria-label="Loading automation rules">{[0,1,2].map(item=><div key={item} className={styles.skeleton} aria-hidden="true"/>)}</div>;
 const action=policies.length?<button type="button" className={base.primary} disabled={busy} onClick={configure}><Plus size={16}/>Create automation</button>:<Link className={base.primary} href={hasDatabases?topologyHref:databasesHref}>{hasDatabases?'Create policy in Topology':'Connect database'}</Link>;
 return <div className={base.policies+" "+styles.workspace}>
  <header className={base.header}><div><h1>Automation</h1><p>Run policy health checks in response to events and keep their execution history.</p></div>{loaded&&action}</header>
  {(error||loadError)&&<p role="alert" className={styles.error}>{error||loadError}</p>}{notice&&<p role="status" className={styles.notice}>{notice}</p>}
  <WorkspaceTabs dock label="Automation views" items={[
   {id:'rules',label:'Rules',className:styles.viewport,content:!loaded?loadingView:rules.length?<div className={styles.list}>{rules.map(rule=><article key={rule.id} className={styles.rule}><span className={base.icon}><Lightning size={20}/></span><div className={styles.details}><h2>{rule.name}</h2><p>{graph?.edges.find(edge=>edge.id===rule.policyId)?.name??'Deleted policy'} · {triggerLabel(rule.triggerType)}</p></div><small className={styles.time}>{rule.running?'Checking databases…':rule.queuedRuns?`${rule.queuedRuns} ${rule.queuedRuns===1?'check':'checks'} queued`:rule.enabled?'Waiting for an event':'Paused'}</small><span className={rule.enabled?styles.enabled:styles.paused}>{rule.enabled?'Enabled':'Paused'}</span><div className={styles.actions}><button type="button" className={base.edit} disabled={busy||!rule.enabled||rule.running||rule.queuedRuns>0} onClick={()=>void mutate(`/${rule.id}/run`,'POST',{}).then(ok=>{if(ok)setNotice('Health check queued. Results will appear in Runs.')} )}><Play size={15}/>Run now</button><button type="button" className={base.edit} disabled={busy} onClick={()=>void mutate(`/${rule.id}`,'PATCH',{enabled:!rule.enabled})}>{rule.enabled?<Pause size={15}/>:<Play size={15}/>} {rule.enabled?'Pause':'Resume'}</button>
   <button type="button" className={base.edit+" "+styles.remove} disabled={busy||rule.running}
     title={rule.running?'Wait for the check to finish':'Delete rule'} aria-label={'Delete rule '+rule.name}
     onClick={()=>{setTarget(rule);setDeleteError('');confirmation.current?.showModal()}}>
     <Trash size={16}/>
   </button></div></article>)}</div>:<div className={styles.empty}><span className={base.icon}><Lightning size={21}/></span><h2>No automation rules configured</h2><p>{policies.length?'Choose an event that should trigger a health check for your policy databases.':hasDatabases?'Create and connect a policy in Topology to automate its database health checks.':'Connect databases and create a policy to get started.'}</p>{action}</div>},
   {id:'runs',label:'Runs',className:styles.viewport,content:!loaded?loadingView:runs.length?<div className={styles.list}>{runs.map(run=><article className={styles.rule+" "+styles.run} key={run.id}>{run.status==='succeeded'?<CheckCircle size={22} color="#15803d"/>:run.status==='failed'?<WarningCircle size={22} color="#b45309"/>:<Clock size={22}/>}<div className={styles.details}><h2>{run.name}{run.ruleId===null&&<span className={styles.deleted}>Deleted rule</span>}</h2><p>{run.summary}</p><small className={styles.event}>{run.event||triggerLabel(run.triggerType)}</small></div><time className={styles.time} dateTime={run.status==='queued'?run.queuedAt:run.startedAt}>{new Date(run.status==='queued'?run.queuedAt:run.startedAt).toLocaleString()}</time><span data-status={run.status} className={run.status==='succeeded'?styles.enabled:styles.paused}>{run.status}</span></article>)}</div>:<div className={styles.empty}><Clock size={24}/><h2>No execution history yet</h2><p>Event-triggered and manual checks will appear here. Deleting a rule preserves its execution history.</p></div>}
  ]}/>
  <dialog ref={confirmation} className={styles.dialog} aria-labelledby="delete-rule-heading" aria-describedby="delete-rule-description"
    onCancel={event=>{if(busy)event.preventDefault()}} onClose={()=>setTarget(null)}>
    <h2 id="delete-rule-heading">Delete automation rule?</h2>
    <p id="delete-rule-description">Deleting <strong>{target?.name}</strong> stops future event checks and cancels queued checks. Past runs remain in execution history.</p>
    {deleteError&&<p role="alert" className={styles.error}>{deleteError}</p>}
    <footer>
      <button type="button" className={base.edit} disabled={busy} onClick={()=>confirmation.current?.close()}>Cancel</button>
      <button type="button" className={base.edit+" "+styles.confirmDelete} disabled={busy||!target} onClick={()=>void deleteRule()}>{busy?'Deleting…':'Delete rule'}</button>
    </footer>
  </dialog>
  <dialog ref={editor} className={styles.dialog} onCancel={event=>{if(busy)event.preventDefault()}}><header><h2>Create automation</h2><button type="button" aria-label="Close automation editor" disabled={busy} onClick={()=>editor.current?.close()}><X size={20}/></button></header><form onSubmit={async event=>{event.preventDefault();if(await mutate('','POST',{name,policyId:policy,triggerType})){editor.current?.close();setNotice('Automation enabled. Waiting for the next matching event.')}}}>
   <p>Run a read-only health check against every database connected to the selected policy.</p>
   <fieldset disabled={busy}><label>Name<input required minLength={2} maxLength={100} value={name} onChange={event=>{setName(event.target.value);setEditorError('')}}/></label><label>Policy<select required value={policy} onChange={event=>{setPolicy(event.target.value);setEditorError('')}}>{policies.map(edge=><option key={edge.id} value={edge.id}>{edge.name} · {policyDatabaseIDs(edge).length} databases</option>)}</select></label><label>When this happens<select required value={triggerType} aria-describedby="trigger-help" onChange={event=>{setTriggerType(event.target.value);setEditorError('')}}>{triggers.map(trigger=><option key={trigger.value} value={trigger.value}>{trigger.label}</option>)}</select><small id="trigger-help">{triggers.find(trigger=>trigger.value===triggerType)?.description}</small></label></fieldset>{editorError&&<p role="alert" className={styles.error}>{editorError}</p>}<footer><button type="button" className={base.edit} disabled={busy} onClick={()=>editor.current?.close()}>Cancel</button><button className={base.primary} disabled={busy||!policy||!triggerType}>{busy?'Saving…':'Enable automation'}</button></footer>
  </form></dialog>
 </div>
}
