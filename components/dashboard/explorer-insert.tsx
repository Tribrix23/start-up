"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";
import ActionNotice from "./action-notice";
import {useEffect,useRef,useState} from "react";
import {CaretDown,Trash} from "@phosphor-icons/react";
import {schemaTargets} from "@/lib/clusters/explorer-targets";
import type {TopologyGraph} from "@/lib/clusters/topology";
import DatabaseProviderIcon from "./database-provider-icon";
import type {Group} from "@/lib/clusters/explorer";
import {parseExplorerCsv} from "@/lib/clusters/explorer-csv";
import NavigationIcon from "./navigation-icon";
import motion from "./navigation-motion.module.css";
import RoundedSelect from "./rounded-select";
import styles from "./explorer-actions.module.css";
import base from "./workspace-policies.module.css";

export default function InsertMenu({group,cluster,addColumn,done,databases,selection,managed,selectedCount=0,onDelete}:{selectedCount?:number;onDelete?:()=>void;databases:Group["sources"];selection:string;managed:boolean;group:Group;cluster:string;addColumn:()=>void;done:(notice:string)=>void}){
 const menu=useRef<HTMLDivElement>(null);
 const [mode,show]=useState<"row"|"csv"|null>(null);
 const deleting=selectedCount>0;
 const deleteText=selectedCount>1?"Delete "+selectedCount+" rows":"Delete row";
 useEffect(()=>{if(selectedCount>0)menu.current?.hidePopover()},[selectedCount]);
 return <>
  <button type="button" className={styles.insertButton} data-delete={deleting} aria-label={deleting?deleteText:"Insert"} aria-haspopup={deleting?"dialog":"menu"} disabled={group.schema!=="public"} onClick={e=>{
    if(deleting){onDelete?.();return;}
    const p=menu.current!,r=e.currentTarget.getBoundingClientRect();
    p.style.left=Math.max(8,r.right-220)+"px";p.style.top=r.bottom+5+"px";p.showPopover();
  }}><span aria-hidden="true" className={styles.insertFace}>Insert<CaretDown size={14}/></span><span aria-hidden="true" className={styles.deleteFace}><Trash size={14}/>{deleteText}</span></button>
  <div ref={menu} popover="auto" className={styles.selectMenu+" "+styles.insertMenu}>
    <button type="button" className={motion.trigger} onClick={()=>{menu.current?.hidePopover();show("row")}}><NavigationIcon name="insert-row" size={16}/><span>Insert row</span></button>
    <button type="button" className={motion.trigger} onClick={()=>{menu.current?.hidePopover();addColumn()}}><NavigationIcon name="insert-column" size={16}/><span>Insert column</span></button>
    <button type="button" className={motion.trigger} onClick={()=>{menu.current?.hidePopover();show("csv")}}><NavigationIcon name="import-csv" size={16}/><span>Import data from CSV</span></button>
  </div>
  {mode&&<InsertDialog databases={databases} selection={selection} managed={managed} group={group} cluster={cluster} mode={mode} close={()=>show(null)} done={message=>{show(null);done(message)}}/>}
 </>;
}

function InsertDialog({group,cluster,mode,close,done,databases,selection,managed}:{databases:Group["sources"];selection:string;managed:boolean;group:Group;cluster:string;mode:"row"|"csv";close:()=>void;done:(message:string)=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const [database,setDatabase]=useState("");
 const [scope,setScope]=useState("");
 const [graph,setGraph]=useState<TopologyGraph|null>(null);
 useEffect(()=>{
  const ctrl=new AbortController();
  dashboardFetch("/api/clusters/"+cluster+"/topology",{cache:"no-store",signal:ctrl.signal}).then(async r=>{
    if(!r.ok)throw Error("Could not load policies.");
    setGraph(await r.json());
  }).catch(e=>{if(!ctrl.signal.aborted)setError(e.message)});
  return ()=>ctrl.abort();
 },[cluster]);
 const targets=graph?schemaTargets(graph,JSON.parse(selection),databases):[];
 const chosen=targets.find(t=>t.id===scope)??(targets.length===1?targets[0]:undefined);
 const members=chosen?.members??[];
 const routed=!!chosen?.policy&&managed;
 const selectedDatabase=members.includes(database)?database:members.length===1?members[0]:"";
 const target=routed?(group.sources.find(db=>members.includes(db.id))?.id??members[0]):selectedDatabase;

 const [values,setValues]=useState<Record<string,string>>({});
 const [nulls,setNulls]=useState<string[]>([]);
 const [csv,setCsv]=useState<Record<string,string>[]|null>(null);
 useEffect(()=>{ref.current?.showModal()},[]);
 return <dialog ref={ref} className={styles.popup+" "+styles.insertDialog} aria-labelledby="insert-heading" onCancel={e=>{if(busy)e.preventDefault();else close()}}>
  <header><h2 id="insert-heading">{mode==="row"?"Insert row":"Import CSV"}</h2><button type="button" disabled={busy} aria-label="Close insert dialog" onClick={close}>×</button></header>
  <form onSubmit={async e=>{
    e.preventDefault();if(busy||!chosen||!target)return;
    setBusy(true);setError("");
    try{
      const data=mode==="csv"?csv:[Object.fromEntries(group.columns.filter(c=>values[c.name]!==undefined||nulls.includes(c.name)).map(c=>[c.name,nulls.includes(c.name)?null:values[c.name]]))];
      if(!data?.length)throw Error("Choose CSV data first.");
      const r=await dashboardFetch("/api/clusters/"+cluster+"/databases/"+target+"/explore?insert=1",{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({schema:group.schema,table:group.name,rows:data,policy:chosen.policy,members}),signal:AbortSignal.timeout(20000)
      });
      const result=await r.json();if(!r.ok)throw Error(result.error||"Could not confirm insert. Refresh before retrying.");
      done(result.inserted+" "+(result.inserted===1?"row":"rows")+" inserted.");
    }catch(err){setError((err as Error).message);setBusy(false)}
  }}>
    <fieldset className={styles.fields} disabled={busy}>
      <p>{group.schema}.{group.name}</p>
      <label>Apply to<RoundedSelect value={chosen?.id??""} onChange={e=>{setScope(e.target.value);setDatabase("");setError("")}}>
        <option value="" disabled>{!graph?"Loading policies…":"Choose policy or database"}</option>
        {targets.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
      </RoundedSelect></label>
      {chosen&&<div className={styles.members}>{members.map(id=>{
        const db=databases.find(d=>d.id===id);return <span key={id}><DatabaseProviderIcon adapter={db?.adapter??""} size={15}/>{db?.name??"Disconnected"}</span>
      })}</div>}
      {chosen?.policy&&!routed&&members.length>1&&<label>Insert into database<RoundedSelect value={selectedDatabase} onChange={e=>setDatabase(e.target.value)}>
        <option value="" disabled>Choose database in this policy</option>
        {members.map(id=><option key={id} value={id}>{databases.find(db=>db.id===id)?.name??"Disconnected"}</option>)}
      </RoundedSelect></label>}
      {routed&&<p>Pollybase automatically chooses the shard owners and maintains the policy’s replica count.</p>}
      <p>Sharded tables route new records through Pollybase. Supply the primary and shard keys explicitly. For ordinary tables, untouched fields use their database defaults.</p>
      {mode==="csv"?<>
        <label>CSV file<input type="file" accept=".csv,text/csv" onChange={async e=>{
          setCsv(null);setError("");const file=e.target.files?.[0];if(!file)return;
          try{if(file.size>200000)throw Error("Use a CSV under 200 KB.");setCsv(parseExplorerCsv(await file.text(),group.columns.map(c=>c.name)))}catch(err){setError((err as Error).message)}
        }}/></label>
        <p>Use column names in the header. Empty CSV fields are empty strings. Import up to 100 rows at a time.</p>
        {csv&&<strong>{csv.length} rows ready to import</strong>}
      </>:group.columns.map(c=><div className={styles.insertField} key={c.name}>
        <label>{c.name}{c.primary?" · PK":""}<small>{c.type}</small><input value={values[c.name]??""} disabled={nulls.includes(c.name)} placeholder="Use default" onChange={e=>setValues({...values,[c.name]:e.target.value})}/></label>
        <label className={styles.mask}><input type="checkbox" checked={nulls.includes(c.name)} onChange={e=>setNulls(e.target.checked?[...nulls,c.name]:nulls.filter(n=>n!==c.name))}/>NULL</label>
      </div>)}
      <ActionNotice message={error} title="Could not insert records"/>
    </fieldset>
    <footer><button type="button" disabled={busy} className={base.edit} onClick={close}>Cancel</button>
      <button className={base.primary} disabled={busy||!chosen||!target||(mode==="csv"&&!csv)}>{busy?"Saving…":mode==="csv"?"Import rows":"Insert row"}</button></footer>
  </form>
 </dialog>;
}
