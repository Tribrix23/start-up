"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";

import {memo,useCallback,useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {ArrowClockwise,ArrowDown,BookmarkSimple,CaretRight,Check,Clock,Copy,DownloadSimple,Funnel,MagnifyingGlass,Pause,Play,Receipt,Trash,X} from '@phosphor-icons/react';
import {defaultLogFilters,logQuery,logRanges,mergeLogEntries,logRenderWindow,validLogFilters,type LogEntry,type LogFilters,type LogSnapshot} from '@/lib/clusters/log-view';
import ActionNotice from './action-notice';
import RoundedSelect from './rounded-select';
import styles from './live-log-viewer.module.css';

type View={id:string;name:string;filters:LogFilters};
const clockFormatter=new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
const dayFormatter=new Intl.DateTimeFormat(undefined,{month:'short',day:'2-digit'});
const minuteFormatter=new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit',hour12:false});
const fullDateFormatter=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'medium'});
const durationFormatter=new Intl.NumberFormat(undefined,{maximumFractionDigits:1});
const time=(value:string)=>clockFormatter.format(new Date(value));
const shortTime=(value:number)=>minuteFormatter.format(value);
const localDate=(value:string)=>{const d=new Date(value);return Number.isFinite(d.getTime())?new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16):''};
function subscribeOnline(notify:()=>void){window.addEventListener('online',notify);window.addEventListener('offline',notify);return()=>{window.removeEventListener('online',notify);window.removeEventListener('offline',notify)}}

function LogDetails({entry,close}:{entry:LogEntry;close:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),[copied,setCopied]=useState(false);
 useEffect(()=>{dialog.current?.showModal()},[]);
 return <dialog ref={dialog} className={styles.details} onCancel={close} aria-labelledby="log-detail-title">
  <header><div><span>Event details</span><h2 id="log-detail-title">{entry.source}</h2></div><button type="button" aria-label="Close event details" onClick={close}><X size={18}/></button></header>
  <div className={styles.detailBody}><span className={styles.level} data-level={entry.severity}><i/>{entry.severity}</span><p>{entry.message}</p>
   <dl>{[['Timestamp',new Date(entry.at).toLocaleString()],['Event ID',entry.id],['Request ID',entry.requestId],['Method',entry.method],['Route',entry.path],['Status',entry.status],['Read path',entry.trace?.route],['Admission wait',entry.trace && entry.trace.admissionMs+' ms'],['Provider checkouts',entry.trace?.checkouts],['Total checkout time',entry.trace && entry.trace.checkoutMs+' ms'],['Checkout issue',entry.trace?.problem],['Connection ID',entry.trace?.connectionId],['Duration',entry.durationMs===null?null:`${entry.durationMs.toFixed(2)} ms`]].filter(([,value])=>value!==null&&value!==undefined).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
   <details><summary>Event JSON</summary><pre>{JSON.stringify(entry,null,2)}</pre></details>
  </div><footer><button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(JSON.stringify(entry,null,2));setCopied(true)}catch{setCopied(false)}}}>{copied?<Check size={15}/>:<Copy size={15}/>} {copied?'Copied':'Copy JSON'}</button><button type="button" onClick={close}>Close</button></footer>
 </dialog>;
}

const LogRow=memo(function LogRow({entry,select}:{entry:LogEntry;select:(entry:LogEntry)=>void}){
 return <tr className={styles.logRow} onClick={()=>select(entry)}><td><time dateTime={entry.at} title={fullDateFormatter.format(new Date(entry.at))}><span>{dayFormatter.format(new Date(entry.at))}</span>{time(entry.at)}</time></td><td><span className={styles.level} data-level={entry.severity}><i/>{entry.status??entry.severity}</span></td><td><span className={styles.sourceTag}>{entry.source}</span></td><td><code className={styles.method}>{entry.method??'—'}</code></td><td><button type="button" className={styles.message} onClick={e=>{e.stopPropagation();select(entry)}} title={entry.message}>{entry.path&&<code>{entry.path}</code>}<span>{entry.message}</span></button></td><td><code className={styles.duration}>{entry.durationMs===null?'—':`${durationFormatter.format(entry.durationMs)} ms`}</code></td><td><button type="button" className={styles.iconButton} aria-label={`Inspect event ${entry.id}`} onClick={e=>{e.stopPropagation();select(entry)}}><CaretRight size={14}/></button></td></tr>;
});

function RequestHealth({health,recovery}:LogSnapshot) {
 if(!health) return null;
 const {requests,failed,throttled,p95,providerIssues}=health;
 return <section className={styles.health} aria-label="Matching HTTP requests and cluster recovery">
  <dl>
   <div><dt>Matching requests</dt><dd>{requests.toLocaleString()}</dd></div>
   <div><dt>95th percentile</dt><dd>{p95===null?'—':Math.round(p95)+' ms'}</dd></div>
   <div><dt>Server errors</dt><dd>{failed}</dd></div>
   <div><dt>Throttled</dt><dd>{throttled}</dd></div>
   <div><dt>Checkout issues</dt><dd>{providerIssues}</dd></div>
  </dl>
  {recovery && recovery.pending>0 && <div role="status">
   <strong>Cluster-wide · {recovery.pending} unconfirmed table writes over 30 seconds old</strong>
   {recovery.oldest && <> · Oldest since {new Date(recovery.oldest).toLocaleString()}.</>}
   {recovery.requestId && <> Search for request <code>{recovery.requestId}</code>.</>} Verify the destination before retrying. Use the original idempotency key and payload.
  </div>}
  {recovery?.cascade && <div role="status">
   <strong>Cluster-wide · Related write awaiting completion</strong> · {recovery.cascade.state} since {new Date(recovery.cascade.since).toLocaleString()}.
   Check the recovery worker and participating databases for job <code>{recovery.cascade.jobId}</code> ({recovery.cascade.attempts} attempts). Avoid manual writes until it finishes.
  </div>}
  {(providerIssues>0||failed>0||throttled>0) && <div role="status">
   {providerIssues>0?'Check the connection ID and checkout issue in event details. A cooldown means repeated connection failures. ':failed>0?'Inspect failed requests by request ID and check the affected service. ':''}
   {throttled>0 && 'Reduce parallel requests and follow the Retry-After header.'}
  </div>}
 </section>
}

export default function LiveLogViewer({clusterId}:{clusterId:string}){
 const online=useSyncExternalStore(subscribeOnline,()=>navigator.onLine,()=>true);
 const [filters,setFilters]=useState<LogFilters>(defaultLogFilters),[applied,setApplied]=useState<LogFilters>(filters);
 const [snapshot,setSnapshot]=useState<LogSnapshot|null>(null),[rows,setRows]=useState<LogEntry[]>([]),[error,setError]=useState(''),[live,setLive]=useState(true),[refreshing,setRefreshing]=useState(false),[older,setOlder]=useState(false),[more,setMore]=useState(false),[sidebar,setSidebar]=useState(true),[selected,setSelected]=useState<LogEntry|null>(null);
 const [newCount,setNewCount]=useState(0),[scrollTop,setScrollTop]=useState(0);
 const tableFrame=useRef<HTMLDivElement>(null),rowState=useRef<LogEntry[]>([]),unseen=useRef<LogEntry[]>([]),historyLoaded=useRef(false),scrollOffset=useRef(0),scrollAnimation=useRef<number|null>(null);
 const selectEntry=useCallback((entry:LogEntry)=>setSelected(entry),[]);
 const [tableHeight,setTableHeight]=useState(570);
 const renderWindow=logRenderWindow(rows.length,scrollTop,tableHeight);
 useEffect(()=>{
  const element=tableFrame.current;if(!element)return;
  const observer=new ResizeObserver(entries=>setTableHeight(Math.max(1,entries[0].contentRect.height)));
  observer.observe(element);return()=>observer.disconnect();
 },[]);
 const [views,setViews]=useState<View[]>([]),[savingView,setSavingView]=useState(false),[viewName,setViewName]=useState(''),[sourceSearch,setSourceSearch]=useState(''),[notice,setNotice]=useState({message:'',title:'',tone:'success' as 'success'|'error',sequence:0});
 const root=useRef<HTMLDivElement>(null),controller=useRef<AbortController|null>(null),pending=useRef(false),generation=useRef(0),queryWindow=useRef<{from:string;to:string}|null>(null),cursor=useRef<LogEntry|null>(null);
 const announce=(message:string,tone:'success'|'error'='success')=>setNotice(n=>({message,title:tone==='success'?'Logs updated':'Could not complete action',tone,sequence:n.sequence+1}));
 useEffect(()=>{if(filters===applied)return;const timer=setTimeout(()=>setApplied(filters),250);return()=>clearTimeout(timer)},[filters,applied]);
 useEffect(()=>{
  let active=true;queueMicrotask(()=>{if(!active)return;try{const value=JSON.parse(localStorage.getItem(`pollybase:log-views:${clusterId}`)??'[]');if(Array.isArray(value))setViews(value.filter(v=>v&&typeof v.id==='string'&&typeof v.name==='string'&&v.name.length<=40&&validLogFilters(v.filters)).slice(0,10))}catch{}});return()=>{active=false}
 },[clusterId]);
 useEffect(()=>()=>{if(scrollAnimation.current!==null)cancelAnimationFrame(scrollAnimation.current)},[]);
 const load=useCallback(async(mode:'replace'|'live'|'older'='replace')=>{
  if(pending.current)return;
  if(mode==='live'&&(document.hidden||!navigator.onLine||root.current?.closest('[hidden]')))return;
  pending.current=true;const request=new AbortController();controller.current=request;const version=generation.current;
  if(mode==='older')setOlder(true);else setRefreshing(true);
  try{
   const query=logQuery(applied,Date.now(),mode==='older'?cursor.current??undefined:undefined);
   if(mode==='older'&&queryWindow.current){query.set('from',queryWindow.current.from);query.set('to',queryWindow.current.to)}
   const response=await dashboardFetch(`/api/clusters/${clusterId}/logs?${query}`,{cache:'no-store',signal:AbortSignal.any([request.signal,AbortSignal.timeout(12000)])});
   const data=await response.json();if(!response.ok)throw Error(data.error??'Logs are temporarily unavailable.');
   if(!Array.isArray(data.entries)||!Array.isArray(data.histogram)||!Array.isArray(data.sources))throw Error('The logs service returned an invalid response.');
   if(version!==generation.current||request.signal.aborted)return;
   const result=data as LogSnapshot;
   if(mode==='replace'){historyLoaded.current=false;unseen.current=[];setNewCount(0);}
   // Retain the exact database cursor (microseconds), not a JS-rounded timestamp.
   if(mode==='live'){
    const existing=new Set([...rowState.current,...unseen.current].map(row=>row.id));
    const arrivals=result.entries.filter(row=>!existing.has(row.id));
    if(scrollOffset.current>30||unseen.current.length){
     unseen.current=mergeLogEntries(arrivals,unseen.current);setNewCount(unseen.current.length);
    }else{
     const merged=mergeLogEntries(result.entries,rowState.current);
     rowState.current=merged;setRows(merged);
    }
    if(!historyLoaded.current){cursor.current=rowState.current.at(-1)??null;setMore(result.hasMore)}
   }else{
    if(mode==='older')historyLoaded.current=true;
    cursor.current=result.entries.at(-1)??(mode==='older'?cursor.current:null);
    const merged=mode==='older'?mergeLogEntries(result.entries,rowState.current):result.entries;
    rowState.current=merged;setRows(merged);setMore(result.hasMore);
   }
   if(mode!=='older'){
    setSnapshot(result);
    if(!historyLoaded.current)queryWindow.current={from:result.from,to:result.to};
   }
   setError('');
  }catch(reason){if(!request.signal.aborted&&version===generation.current)setError((reason as Error).message)}
  finally{if(controller.current===request){pending.current=false;setRefreshing(false);setOlder(false)}}
 },[clusterId,applied]);
 useEffect(()=>{
  generation.current++;controller.current?.abort();pending.current=false;queryWindow.current=null;cursor.current=null;historyLoaded.current=false;rowState.current=[];unseen.current=[];scrollOffset.current=0;if(tableFrame.current)tableFrame.current.scrollTop=0;
  let active=true;queueMicrotask(()=>{if(!active)return;setSnapshot(null);setRows([]);setMore(false);setSelected(null);setNewCount(0);setScrollTop(0);void load()});
  return()=>{active=false;controller.current?.abort();pending.current=false};
 },[load]);
 useEffect(()=>{
  if(!live)return;
  const update=()=>void load('live');const timer=setInterval(update,3000);
  const visibility=()=>{if(!document.hidden)update()};
  document.addEventListener('visibilitychange',visibility);window.addEventListener('online',update);window.addEventListener('focus',visibility);
  return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('online',update);window.removeEventListener('focus',visibility)};
 },[load,live]);
 function change(patch:Partial<LogFilters>){setFilters(f=>({...f,...patch}))}
 function persist(next:View[]){setViews(next);try{localStorage.setItem(`pollybase:log-views:${clusterId}`,JSON.stringify(next))}catch{announce('This browser could not save your views. They remain available until this page closes.','error')}}
 function saveView(event:React.FormEvent){event.preventDefault();if(!viewName.trim()||views.length>=10)return;persist([...views,{id:crypto.randomUUID(),name:viewName.trim().slice(0,40),filters}]);setSavingView(false);setViewName('')}
 function exportLogs(){const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),filters:applied,window:queryWindow.current,loadedRows:rows.length,entries:rows},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`pollybase-logs-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);announce(`Exported ${rows.length.toLocaleString()} loaded events.`)}
 const sources=snapshot?.sources??[],buckets=Array.from({length:24},(_,i)=>snapshot?.histogram.find(b=>b.bucket===i)??{bucket:i,count:0,errors:0,warnings:0});
 const maximum=Math.max(1,...buckets.map(b=>b.count));
 const from=snapshot?Date.parse(snapshot.from):0,to=snapshot?Date.parse(snapshot.to):60000;
 const activeFilters=filters.q||filters.levels.length||filters.sources!==null||filters.method||filters.status;
 return <div ref={root} className={styles.viewer}>
  <ActionNotice {...notice}/>
  <div className={styles.commandBar}>
   <button type="button" className={styles.iconButton} aria-label="Toggle log filters" aria-expanded={sidebar} onClick={()=>setSidebar(v=>!v)}><Funnel size={17}/></button>
   <label className={styles.search}><MagnifyingGlass size={18}/><input type="search" aria-label="Search logs" placeholder="Search messages, routes or request IDs…" maxLength={200} value={filters.q} onChange={e=>change({q:e.target.value})}/>{filters.q&&<button type="button" aria-label="Clear log search" onClick={()=>change({q:''})}><X size={14}/></button>}</label>
   <div className={styles.actions}><button type="button" className={styles.iconButton} aria-label="Refresh logs" disabled={refreshing} onClick={()=>void load()}><ArrowClockwise size={17} className={refreshing?styles.spinning:undefined}/></button><button type="button" className={styles.iconButton} aria-label="Export loaded logs as JSON" title={`Export ${rows.length} loaded rows`} disabled={!rows.length} onClick={exportLogs}><DownloadSimple size={17}/></button><button type="button" className={styles.live} data-live={live&&online&&!error} aria-pressed={live} onClick={()=>{if(live){controller.current?.abort();pending.current=false;setRefreshing(false);setOlder(false)}if(!live)void load('live');setLive(v=>!v)}}>{live?<Pause size={14}/>:<Play size={14}/>}<i/>{live?'Live':'Paused'}</button></div>
  </div>
  <div className={styles.layout} data-sidebar={sidebar}>
   {sidebar&&<aside className={styles.filters} aria-label="Log filters">
    <div className={styles.filterHeading}><h2>Filters</h2><button type="button" onClick={()=>{setFilters(defaultLogFilters());setSourceSearch('')}} disabled={!activeFilters&&filters.range==='60'}>Reset</button></div>
    <section><label className={styles.label} htmlFor="log-range"><Clock size={14}/>Time range</label><RoundedSelect id="log-range" value={filters.range} onChange={e=>{const range=e.target.value;change({range,...(range==='custom'?{from:new Date(Date.now()-3600000).toISOString(),to:new Date().toISOString()}:{})});if(range==='custom')setLive(false)}}>{logRanges.map(r=><option key={r.value} value={r.value}>{r.label}</option>)}<option value="custom">Custom range</option></RoundedSelect>{filters.range==='custom'&&<div className={styles.customDates}><label>From<input type="datetime-local" value={filters.from?localDate(filters.from):''} onChange={e=>change({from:e.target.value?new Date(e.target.value).toISOString():''})}/></label><label>To<input type="datetime-local" value={filters.to?localDate(filters.to):''} onChange={e=>change({to:e.target.value?new Date(e.target.value).toISOString():''})}/></label></div>}</section>
    <section><p className={styles.hint}>Counts reflect the selected time range.</p><h3>Log source <span>{snapshot?sources.length:'—'}</span></h3><input className={styles.sourceSearch} aria-label="Find log source" placeholder="Find source…" value={sourceSearch} onChange={e=>setSourceSearch(e.target.value)}/><div className={styles.choices}>{!sources.length?<p>{snapshot?'No sources in this time range.':'Loading source filters…'}</p>:sources.filter(s=>s.source.toLowerCase().includes(sourceSearch.toLowerCase())).map(source=><label key={source.source}><input type="checkbox" checked={filters.sources===null||filters.sources.includes(source.source)} onChange={e=>{const current=filters.sources??sources.map(s=>s.source);change({sources:e.target.checked?[...current,source.source]:current.filter(s=>s!==source.source)})}}/><span>{source.source}</span><code>{source.count.toLocaleString()}</code></label>)}</div></section>
    <section><h3>Level</h3><p className={styles.hint}>All levels when none are selected.</p><div className={styles.choices}>{(['info','warning','error'] as const).map(level=><label key={level}><input type="checkbox" checked={filters.levels.includes(level)} onChange={e=>change({levels:e.target.checked?[...filters.levels,level]:filters.levels.filter(v=>v!==level)})}/><span className={styles.level} data-level={level}><i/>{level}</span><code>{snapshot?(snapshot.levels[level]?.toLocaleString()??0):'—'}</code></label>)}</div></section>
    <section className={styles.httpFilters}><label>Method<RoundedSelect aria-label="Filter HTTP method" value={filters.method} onChange={e=>change({method:e.target.value})}><option value="">All methods</option>{['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS'].map(m=><option key={m}>{m}</option>)}</RoundedSelect></label><label>Status<RoundedSelect aria-label="Filter HTTP status" value={filters.status} onChange={e=>change({status:e.target.value})}><option value="">All statuses</option>{['2xx','3xx','4xx','5xx'].map(s=><option key={s}>{s}</option>)}</RoundedSelect></label></section>
    <section><div className={styles.filterHeading}><h3><BookmarkSimple size={14}/>Saved views</h3><button type="button" aria-label="Save current log view" disabled={views.length>=10} onClick={()=>setSavingView(v=>!v)}>+ Save</button></div>{savingView&&<form className={styles.saveView} onSubmit={saveView}><input autoFocus aria-label="Saved view name" placeholder="View name" maxLength={40} required value={viewName} onChange={e=>setViewName(e.target.value)}/><button type="submit" aria-label="Save view"><Check size={16}/></button></form>}<div className={styles.savedViews}>{views.map(view=><div key={view.id}><button type="button" onClick={()=>{setFilters(view.filters);if(view.filters.range==='custom')setLive(false)}}>{view.name}</button><button type="button" aria-label={`Delete saved view ${view.name}`} onClick={()=>persist(views.filter(v=>v.id!==view.id))}><Trash size={12}/></button></div>)}</div><p className={styles.hint}>Saved in this browser.</p></section>
    <div className={styles.coverage}><span>Connected sources</span><p>Pollybase API requests, cluster changes and background jobs. Routine dashboard polls are excluded. Provider server logs require a separate collector.</p></div>
   </aside>}
   <div className={styles.results}>
    <div className={styles.resultHeading}><div><span className={styles.eyebrow}>Event stream</span><strong>{snapshot?snapshot.total.toLocaleString():'—'}<span> matching events</span></strong></div><span className={styles.connection} role="status"><i data-state={!online||error?'error':live?'live':'paused'}/>{!online?'Offline · waiting for connection':error?(live?'Reconnecting':'Refresh failed'):!live?'Live updates paused':refreshing?'Checking for events…':'Refreshes every 3 seconds'}</span></div>
    <section className={styles.timeline} aria-label="Log activity timeline"><div className={styles.bars}>{buckets.map((bucket,i)=><button type="button" key={i} disabled={!snapshot||!bucket.count} title={`${shortTime(from+(to-from)*i/24)} · ${bucket.count} events · ${bucket.errors} errors`} aria-label={`Filter timeline bucket ${i+1}, ${bucket.count} events`} onClick={()=>{change({range:'custom',from:new Date(from+(to-from)*i/24).toISOString(),to:new Date(from+(to-from)*(i+1)/24).toISOString()});setLive(false)}}><span style={{transform:`scaleY(${bucket.count/maximum})`}} data-loading={!snapshot} data-level={bucket.errors?'error':bucket.warnings?'warning':'info'}/></button>)}</div><div className={styles.timelineTicks}>{[0,1,2,3,4].map(i=><span key={i}>{snapshot?shortTime(from+(to-from)*i/4):'—'}</span>)}</div></section>
    {snapshot&&<RequestHealth {...snapshot}/>}
    {error&&<div role="alert" className={styles.error}><span>{error} {rows.length>0?'Showing the last successful results.':''}</span><button type="button" onClick={()=>void load()}>Retry</button></div>}
    {newCount>0&&<button type="button" className={styles.newEvents} onClick={()=>{const merged=mergeLogEntries(unseen.current,rowState.current);unseen.current=[];rowState.current=merged;setRows(merged);setNewCount(0);scrollOffset.current=0;setScrollTop(0);if(tableFrame.current)tableFrame.current.scrollTop=0}}>{newCount.toLocaleString()} new events · Show newest</button>}
    <div ref={tableFrame} className={styles.tableFrame} onScroll={event=>{scrollOffset.current=event.currentTarget.scrollTop;if(scrollAnimation.current===null)scrollAnimation.current=requestAnimationFrame(()=>{scrollAnimation.current=null;setScrollTop(scrollOffset.current)})}} aria-busy={refreshing&&!snapshot}><table aria-rowcount={rows.length+1}><colgroup><col style={{width:115}}/><col style={{width:105}}/><col style={{width:135}}/><col style={{width:70}}/><col/><col style={{width:95}}/><col style={{width:56}}/></colgroup><thead><tr><th>Timestamp</th><th>Level / status</th><th>Source</th><th>Method</th><th>Event message</th><th>Duration</th><th><span className={styles.srOnly}>Details</span></th></tr></thead><tbody>{!snapshot&&!error?Array.from({length:8},(_,i)=><tr key={i} className={styles.skeleton} aria-hidden="true">{Array.from({length:7},(_,j)=><td key={j}><span/></td>)}</tr>):<>{renderWindow.top>0&&<tr className={styles.spacer} aria-hidden="true"><td colSpan={7} style={{height:renderWindow.top}}/></tr>}{rows.slice(renderWindow.start,renderWindow.end).map(entry=><LogRow key={entry.id} entry={entry} select={selectEntry}/>)}{renderWindow.bottom>0&&<tr className={styles.spacer} aria-hidden="true"><td colSpan={7} style={{height:renderWindow.bottom}}/></tr>}</>}</tbody></table>{snapshot&&!rows.length&&<div className={styles.empty}><Receipt size={26}/><h3>No events in this view</h3><p>Try a wider time range or reset your filters. {live?'New matching events will appear automatically.':''}</p>{activeFilters&&<button type="button" onClick={()=>setFilters(defaultLogFilters())}>Reset filters</button>}</div>}</div>

    <footer className={styles.resultFooter}><span>{rows.length.toLocaleString()} loaded{snapshot?` of ${snapshot.total.toLocaleString()}`:''}{rows.length>=2000?' · Display limit reached':''}</span>{more&&rows.length<2000?<button type="button" disabled={older||refreshing} onClick={()=>void load('older')}><ArrowDown size={14}/>{older?'Loading history…':'Load older events'}</button>:snapshot&&rows.length>0?<span>End of loaded history</span>:null}<span>{snapshot?`Checked ${time(snapshot.observedAt)}`:'Waiting for logs'}</span></footer>
   </div>
  </div>
  {selected&&<LogDetails entry={selected} close={()=>setSelected(null)}/>}
 </div>;
}
