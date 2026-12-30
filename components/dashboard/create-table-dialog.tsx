"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";
import {useEffect,useId,useLayoutEffect,useRef,useState} from "react";
import {Plus,Trash} from "@phosphor-icons/react";
import type {Source} from "@/lib/clusters/explorer";
import type {TopologyGraph} from "@/lib/clusters/topology";
import {createTableTargets} from "@/lib/clusters/explorer-targets";
import ActionNotice from "./action-notice";
import RoundedSelect from "./rounded-select";
import DatabaseProviderIcon from "./database-provider-icon";
import styles from "./explorer-actions.module.css";
import base from "./workspace-policies.module.css";

type Column={id:number;name:string;type:string;primary:boolean;nullable:boolean;generated:boolean};
export default function CreateTableDialog({cluster,selected,databases,close,done}:{cluster:string;selected:Source[];databases:Source[];close:()=>void;done:(message:string,table:string,members:string[])=>void}){
 const dialog=useRef<HTMLDialogElement>(null),heading=useId(),next=useRef(2);
 const resizeDialog=useRef<()=>void>(()=>{});
 const [name,setName]=useState(""),[scope,setScope]=useState("");
 const [columns,setColumns]=useState<Column[]>([{id:1,name:"id",type:"uuid",primary:true,nullable:false,generated:true}]);
 const [graph,setGraph]=useState<TopologyGraph|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[closing,setClosing]=useState(false);
 useEffect(()=>{
  const panel=dialog.current;if(!panel)return;
  const fields=panel.querySelector('fieldset')!,header=panel.querySelector('header')!,footer=panel.querySelector('footer')!;
  let frame=0;
  const resize=()=>{
   // Layout measurements ignore the dialog's opening scale animation.
   const natural=header.offsetHeight+fields.scrollHeight+footer.offsetHeight+2;
   panel.style.height=Math.min(natural,window.innerHeight*.9)+'px';
  };
  resizeDialog.current=resize;
  // The opening effect shows the native dialog in this same effect flush.
  frame=requestAnimationFrame(()=>{resize();panel.dataset.sized='true'});
  const observer=new ResizeObserver(()=>{if(panel.open)resize()});
  [fields,header,footer].forEach(element=>observer.observe(element));
  window.addEventListener('resize',resize);
  return()=>{resizeDialog.current=()=>{};cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener('resize',resize)};
 },[]);
 useLayoutEffect(()=>{resizeDialog.current()},[columns,graph,scope]);
 useEffect(()=>{dialog.current?.showModal();const ctrl=new AbortController();dashboardFetch('/api/clusters/'+cluster+'/topology',{signal:ctrl.signal,cache:'no-store'}).then(async r=>{const data=await r.json();if(!r.ok)throw Error(data.error||'Could not load policies.');return data}).then(setGraph).catch(e=>{if(!ctrl.signal.aborted)setError(e.message)});return()=>ctrl.abort()},[cluster]);
 const targets=graph?createTableTargets(graph,databases):[];
 const initial=selected.length===1?targets.find(t=>t.id==='database:'+selected[0].id):targets.find(t=>t.policy&&t.members.length===selected.length&&t.members.every(id=>selected.some(db=>db.id===id)));
 const chosen=targets.find(t=>t.id===scope)??(!scope?initial:undefined);
 function dismiss(){if(busy||closing)return;setClosing(true);setTimeout(close,matchMedia('(prefers-reduced-motion:reduce)').matches?0:160)}
 function update(id:number,patch:Partial<Column>){setColumns(list=>list.map(c=>c.id===id?{...c,...patch}:c))}
 const duplicate=new Set(columns.map(c=>c.name.trim().toLowerCase())).size!==columns.length;
 return <dialog ref={dialog} className={styles.popup+' '+styles.newTableDialog} data-closing={closing} aria-labelledby={heading} onCancel={e=>{e.preventDefault();dismiss()}}>
  <header><h2 id={heading}>New table</h2><button type="button" aria-label="Close new table" disabled={busy} onClick={dismiss}>×</button></header>
  <form onSubmit={async e=>{
   e.preventDefault();if(busy||!chosen||duplicate)return;setBusy(true);setError('');
   try{
    const response=await dashboardFetch('/api/clusters/'+cluster+'/databases/'+chosen.members[0]+'/explore',{method:'PATCH',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(85000),body:JSON.stringify({action:'create_table',schema:'public',table:name.trim(),policy:chosen.policy,members:chosen.members,columns:columns.map(c=>({name:c.name.trim(),options:{type:c.type,primary:c.primary,nullable:c.nullable,defaultMode:c.generated&&c.type==='uuid'?'uuid':'none'}}))})});
    const data=await response.json();if(!response.ok)throw Error(data.error||'Could not create table.');
    done('Table '+name.trim()+' created in '+data.databases+' '+(data.databases===1?'database.':'databases.'),name.trim(),chosen.members);
   }catch(e){setError((e as Error).message);setBusy(false)}
  }}>
   <div className={styles.formScroll}><fieldset disabled={busy} className={styles.fields}>
    <label>Apply to<RoundedSelect required value={chosen?.id??''} onChange={e=>{setScope(e.target.value);setError('')}}><option value="" disabled>{graph?'Choose a policy or database':'Loading policies…'}</option><optgroup label="Policies">{targets.filter(t=>t.policy).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</optgroup><optgroup label="Databases">{targets.filter(t=>!t.policy).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</optgroup></RoundedSelect></label>
    {chosen&&<><div className={styles.members}>{chosen.members.map(id=>{const db=databases.find(d=>d.id===id);return <span key={id}><DatabaseProviderIcon adapter={db?.adapter??''} size={15}/>{db?.name??'Disconnected'}{!selected.some(d=>d.id===id)&&' · outside selection'}</span>})}</div><p>{chosen.policy?'Creates an empty table in every database in this policy.':'Creates an empty table in the chosen database.'}</p></>}
    {graph&&!targets.length&&<p role="status">Connect a PollyDB partition or PostgreSQL database to create tables.</p>}
    <label>Table name<input required autoComplete="off" value={name} maxLength={63} onChange={e=>setName(e.target.value)} placeholder="table_name"/></label>
    <p>Schema: public</p>
    <strong>Columns</strong>
    {columns.map((c,index)=><div className={styles.newTableColumn} key={c.id}>
     <div className={styles.pair}><label>Name<input required aria-label={'Column '+(index+1)+' name'} maxLength={63} value={c.name} onChange={e=>update(c.id,{name:e.target.value})} placeholder="column_name"/></label><label>Data type<RoundedSelect value={c.type} onChange={e=>update(c.id,{type:e.target.value,generated:false})}>{['uuid','text','integer','bigint','numeric','boolean','date','timestamp','timestamptz','jsonb'].map(t=><option key={t}>{t}</option>)}</RoundedSelect></label></div>
     <div className={styles.newTableFlags}><label><input type="checkbox" checked={c.primary} onChange={e=>update(c.id,{primary:e.target.checked,nullable:e.target.checked?false:c.nullable})}/>Primary key</label><label><input type="checkbox" disabled={c.primary} checked={c.nullable} onChange={e=>update(c.id,{nullable:e.target.checked})}/>Allow nulls</label>{c.type==='uuid'&&<label><input type="checkbox" checked={c.generated} onChange={e=>update(c.id,{generated:e.target.checked})}/>Generate UUID</label>}<button type="button" disabled={columns.length===1} aria-label={'Remove column '+(index+1)} onClick={()=>setColumns(list=>list.filter(item=>item.id!==c.id))}><Trash size={15}/></button></div>
    </div>)}
    {duplicate&&<p role="alert">Column names must be unique.</p>}
    <button type="button" className={base.edit} disabled={columns.length>=32} onClick={()=>setColumns(list=>[...list,{id:next.current++,name:'',type:'text',primary:false,nullable:true,generated:false}])}><Plus size={15}/>Add column</button>
   </fieldset></div>
   <ActionNotice message={error} title="Could not create table"/>
   <footer><button type="button" disabled={busy} className={base.edit} onClick={dismiss}>Cancel</button><button className={base.primary} disabled={busy||!chosen||!name.trim()||duplicate}>{busy?'Creating…':'Create table'}</button></footer>
  </form>
 </dialog>;
}
