"use client";

import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {ArrowClockwise,Bell,CheckCircle,Plus,Receipt,X} from '@phosphor-icons/react';
import WorkspaceTabs from './workspace-tabs';
import RoundedSelect from './rounded-select';
import base from './workspace-policies.module.css';
import popup from './explorer-actions.module.css';
import styles from './workspace-logs.module.css';

type Metric='unreachable'|'latency'|'connections'|'storage';
type Rule={id:string;name:string;metric:Metric;connectionId:string|null;database:string;threshold:number;severity:'warning'|'error';enabled:boolean};
type Event={id:string;severity:string;source:string;message:string;at:string};
type Active={ruleId:string;connectionId:string;name:string;database:string;metric:Metric;threshold:number;severity:string;value:number;at:string;openedAt:string;stale:boolean};
type Snapshot={events:Event[];rules:Rule[];active:Active[];databases:{id:string;name:string}[]};
type Draft=Omit<Rule,'id'|'database'>&{id?:string};
const labels:Record<Metric,string>={unreachable:'Database unreachable',latency:'Probe latency',connections:'Database connections',storage:'Database storage'};
const units:Record<Metric,string>={unreachable:'',latency:' ms',connections:' connections',storage:' MB'};
const blank=():Draft=>({name:'',metric:'unreachable',connectionId:null,threshold:0,severity:'warning',enabled:true});
const date=(value:string)=>new Date(value).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
const condition=(rule:Pick<Rule,'metric'|'threshold'>)=>rule.metric==='unreachable'?'Monitoring probe fails':`${labels[rule.metric]} above ${rule.threshold.toLocaleString()}${units[rule.metric]}`;

function Loading(){return <div role="status" aria-label="Loading cluster events" aria-busy="true" className={styles.loading}><div aria-hidden="true">{[0,1,2,3,4].map(row=><div key={row}>{[0,1,2,3].map(cell=><span key={cell}/>)}</div>)}</div></div>}
function Empty({alerts=false,filtered=false}:{alerts?:boolean;filtered?:boolean}){return <div className={styles.empty}><span className={base.icon}>{alerts?<Bell size={20}/>:<Receipt size={20}/>}</span><h2>{filtered?'No matching results':alerts?'No alert rules yet':'No recorded events'}</h2><p>{filtered?'Try a different search or severity.':alerts?'Create a rule to watch database availability, latency, connections or storage.':'Database changes, policy updates and job activity will appear here.'}</p></div>}

export default function WorkspaceLogs({clusterId}:{clusterId:string}){
 const [data,setData]=useState<Snapshot|null>(null),[filter,setFilter]=useState(''),[severity,setSeverity]=useState('all'),[error,setError]=useState(''),[refreshing,setRefreshing]=useState(false),[busy,setBusy]=useState(false),[updated,setUpdated]=useState<string|null>(null);
 const [draft,setDraft]=useState<Draft>(blank),[formError,setFormError]=useState(''),[deleting,setDeleting]=useState<Rule|null>(null);
 const editor=useRef<HTMLDialogElement>(null),confirmation=useRef<HTMLDialogElement>(null);
 const endpoint=`/api/clusters/${clusterId}`;
 const refresh=useCallback(async(signal?:AbortSignal)=>{
  setRefreshing(true);
  try{const response=await fetch(`${endpoint}/events`,{cache:'no-store',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000)});const body=await response.json();if(!response.ok)throw Error(body.error||'Could not load events.');if(!signal?.aborted){setData(body);setError('');setUpdated(new Date().toISOString())}}
  catch(reason){if(!signal?.aborted)setError((reason as Error).message)}finally{if(!signal?.aborted)setRefreshing(false)}
 },[endpoint]);
 useEffect(()=>{const controller=new AbortController();queueMicrotask(()=>{if(!controller.signal.aborted)void refresh(controller.signal)});return()=>controller.abort()},[refresh]);
 async function mutate(path:string,method:string,body?:unknown){
  const response=await fetch(endpoint+path,{method,headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
  const result=await response.json();if(!response.ok)throw Error(result.error||'Could not save changes.');
 }
 function edit(rule?:Rule){setDraft(rule?{...rule}:blank());setFormError('');editor.current?.showModal()}
 async function save(event:FormEvent){event.preventDefault();if(busy)return;setBusy(true);setFormError('');try{await mutate('/alerts'+(draft.id?'/'+draft.id:''),draft.id?'PUT':'POST',draft);editor.current?.close();await refresh()}catch(reason){setFormError((reason as Error).message)}finally{setBusy(false)}}
 async function toggle(rule:Rule){if(busy)return;setBusy(true);try{await mutate('/alerts/'+rule.id,'PUT',{...rule,enabled:!rule.enabled});await refresh()}catch(reason){setError((reason as Error).message)}finally{setBusy(false)}}
 async function remove(){if(!deleting||busy)return;setBusy(true);setFormError('');try{await mutate('/alerts/'+deleting.id,'DELETE');confirmation.current?.close();setDeleting(null);await refresh()}catch(reason){setFormError((reason as Error).message)}finally{setBusy(false)}}
 const query=filter.trim().toLowerCase();
 const matches=(text:string,level:string)=>text.toLowerCase().includes(query)&&(severity==='all'||severity===level);
 const events=data?.events.filter(event=>matches(`${event.message} ${event.source} ${event.severity}`,event.severity))??[];
 const rules=data?.rules.filter(rule=>matches(`${rule.name} ${rule.database} ${labels[rule.metric]}`,rule.severity))??[];
 const active=data?.active.filter(alert=>matches(`${alert.name} ${alert.database} ${labels[alert.metric]}`,alert.severity))??[];
 const filtered=!!query||severity!=='all';
 const logs=<>{data===null?error?<p className={styles.note}>Event history is unavailable.</p>:<Loading/>:events.length?<div className={styles.tableWrap}><table><thead><tr><th>Time</th><th>Severity</th><th>Source</th><th>Event</th></tr></thead><tbody>{events.map(event=><tr key={event.id}><td><time dateTime={event.at} title={new Date(event.at).toLocaleString()}>{date(event.at)}</time></td><td><span className={styles.badge} data-level={event.severity}>{event.severity}</span></td><td>{event.source}</td><td>{event.message}</td></tr>)}</tbody></table></div>:<Empty filtered={filtered}/>}<p className={styles.note}>Latest 200 events. Event messages exclude credentials, SQL and raw database errors.</p></>;
 const alerts=<>{data===null?error?<p className={styles.note}>Alert rules are unavailable.</p>:<Loading/>:<>
  <div className={styles.sectionHeading}><div><h2>Alert rules <span>{data.rules.length}</span></h2><p>Evaluated with hourly monitoring. Notifications appear here and in Logs.</p></div><button type="button" className={base.primary} onClick={()=>edit()}><Plus size={15}/>Create rule</button></div>
  {active.length>0&&<section className={styles.active} aria-label="Firing alerts"><h3>Firing alerts · {active.length}</h3>{active.map(alert=><div key={alert.ruleId+alert.connectionId}><Bell size={17}/><div><strong>{alert.name}</strong><p>{alert.database} · {alert.metric==='unreachable'?'Probe failed':`${alert.value.toLocaleString(undefined,{maximumFractionDigits:1})}${units[alert.metric]}`} · {alert.stale?'Observation is stale':'Observed '+date(alert.at)}</p></div><span className={styles.badge} data-level={alert.severity}>{alert.severity}</span></div>)}</section>}
  {rules.length?<div className={styles.rules}>{rules.map(rule=><article key={rule.id}><span className={styles.ruleIcon}>{rule.enabled?<Bell size={19}/>:<CheckCircle size={19}/>}</span><div className={styles.ruleContent}><h3>{rule.name}<span className={styles.badge} data-level={rule.enabled?rule.severity:'disabled'}>{rule.enabled?rule.severity:'Paused'}</span></h3><p>{condition(rule)} · {rule.database}</p></div><div className={styles.ruleActions}><button type="button" disabled={busy} onClick={()=>void toggle(rule)}>{rule.enabled?'Pause':'Enable'}</button><button type="button" disabled={busy} onClick={()=>edit(rule)}>Edit</button><button type="button" disabled={busy} onClick={()=>{setDeleting(rule);setFormError('');confirmation.current?.showModal()}} aria-label={`Delete ${rule.name}`}>Delete</button></div></article>)}</div>:<Empty alerts filtered={filtered}/>} 
 </>}</>;
 return <div className={`${base.policies} ${styles.root}`}>
  <header className={base.header}><div><h1>Logs &amp; Alerts</h1><p>Control-plane audit events, sanitized gateway writes and cluster alert rules.</p></div><div className={styles.toolbar}><input type="search" aria-label="Filter events and rules" placeholder="Filter events…" maxLength={200} value={filter} onChange={event=>setFilter(event.target.value)}/><RoundedSelect aria-label="Filter by severity" value={severity} onChange={event=>setSeverity(event.target.value)}><option value="all">All severities</option><option value="info">Info</option><option value="warning">Warning</option><option value="error">Error</option></RoundedSelect><button type="button" className={base.edit} disabled={refreshing||busy} onClick={()=>void refresh()}><ArrowClockwise size={15} className={refreshing?styles.spinning:undefined}/>{refreshing?'Refreshing':'Refresh'}</button></div></header>
  {error&&<p role="alert" className={styles.error}>{error} <button type="button" onClick={()=>void refresh()} disabled={refreshing}>Retry</button></p>}
  <WorkspaceTabs urlKey="option" label="Logs and alerts" items={[{id:'logs',label:'Logs',className:styles.panel,content:logs},{id:'alerts',label:`Alerts${data?.active.length?' · '+data.active.length:''}`,className:styles.panel,content:alerts}]}/>
  {updated&&<p className={styles.updated}>Updated {date(updated)}</p>}
  <dialog ref={editor} className={`${popup.popup} ${styles.dialog}`} onCancel={event=>{if(busy)event.preventDefault()}}>
   <form onSubmit={save}><header><h2>{draft.id?'Edit alert rule':'Create alert rule'}</h2><button type="button" disabled={busy} onClick={()=>editor.current?.close()} aria-label="Close alert editor"><X size={18}/></button></header>
    <fieldset className={popup.fields} disabled={busy}>
     <label>Rule name<input required minLength={2} maxLength={100} autoFocus value={draft.name} onChange={event=>setDraft({...draft,name:event.target.value})} placeholder="e.g. Database unavailable"/></label>
     <label>Database<RoundedSelect value={draft.connectionId??''} aria-label="Database" onChange={event=>setDraft({...draft,connectionId:event.target.value||null})}><option value="">All PostgreSQL databases</option>{data?.databases.map(database=><option key={database.id} value={database.id}>{database.name}</option>)}</RoundedSelect></label>
     <label>Condition<RoundedSelect value={draft.metric} aria-label="Alert condition" onChange={event=>{const metric=event.target.value as Metric;setDraft({...draft,metric,threshold:metric==='unreachable'?0:metric==='latency'?500:metric==='connections'?100:1000})}}>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</RoundedSelect></label>
     {draft.metric!=='unreachable'&&<label>Above threshold ({units[draft.metric].trim()})<input type="number" required min="0" max="1000000000000" step="any" value={Number.isFinite(draft.threshold)?draft.threshold:''} onChange={event=>setDraft({...draft,threshold:event.target.valueAsNumber})}/></label>}
     <label>Severity<RoundedSelect value={draft.severity} aria-label="Alert severity" onChange={event=>setDraft({...draft,severity:event.target.value as Rule['severity']})}><option value="warning">Warning</option><option value="error">Error</option></RoundedSelect></label>
     <label className={popup.mask}><input type="checkbox" checked={draft.enabled} onChange={event=>setDraft({...draft,enabled:event.target.checked})}/>Rule enabled</label>
     <p>Uses stored observations and the existing hourly collector. Alerts appear in this workspace.</p>
     {formError&&<p role="alert">{formError}</p>}
    </fieldset><footer><button type="button" className={base.edit} disabled={busy} onClick={()=>editor.current?.close()}>Cancel</button><button type="submit" className={base.primary} disabled={busy}>{busy?'Saving…':'Save rule'}</button></footer>
   </form>
  </dialog>
  <dialog ref={confirmation} className={`${popup.popup} ${styles.dialog}`} onCancel={event=>{if(busy)event.preventDefault()}}><header><h2>Delete alert rule?</h2></header><div className={popup.fields}><p>Delete “{deleting?.name}”? Its existing log events will remain.</p>{formError&&<p role="alert">{formError}</p>}</div><footer><button type="button" className={base.edit} disabled={busy} onClick={()=>confirmation.current?.close()}>Cancel</button><button type="button" className={popup.danger} disabled={busy} onClick={()=>void remove()}>{busy?'Deleting…':'Delete rule'}</button></footer></dialog>
 </div>;
}
