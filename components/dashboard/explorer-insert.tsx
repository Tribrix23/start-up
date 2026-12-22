"use client";
import {useEffect,useRef,useState} from "react";
import {CaretDown,Rows,Columns,UploadSimple} from "@phosphor-icons/react";
import type {Group} from "@/lib/clusters/explorer";
import {parseExplorerCsv} from "@/lib/clusters/explorer-csv";
import RoundedSelect from "./rounded-select";
import styles from "./explorer-actions.module.css";
import base from "./workspace-policies.module.css";

export default function InsertMenu({group,cluster,addColumn,done}:{group:Group;cluster:string;addColumn:()=>void;done:(notice:string)=>void}){
 const menu=useRef<HTMLDivElement>(null);
 const [mode,show]=useState<"row"|"csv"|null>(null);
 return <>
  <button type="button" className={styles.insertButton} disabled={group.schema!=="public"} onClick={e=>{
    const p=menu.current!,r=e.currentTarget.getBoundingClientRect();
    p.style.left=Math.max(8,r.right-220)+"px";p.style.top=r.bottom+5+"px";p.showPopover();
  }}>Insert<CaretDown size={14}/></button>
  <div ref={menu} popover="auto" className={styles.selectMenu+" "+styles.insertMenu}>
    <button type="button" onClick={()=>{menu.current?.hidePopover();show("row")}}><Rows size={16}/>Insert row</button>
    <button type="button" onClick={()=>{menu.current?.hidePopover();addColumn()}}><Columns size={16}/>Insert column</button>
    <button type="button" onClick={()=>{menu.current?.hidePopover();show("csv")}}><UploadSimple size={16}/>Import data from CSV</button>
  </div>
  {mode&&<InsertDialog group={group} cluster={cluster} mode={mode} close={()=>show(null)} done={message=>{show(null);done(message)}}/>}
 </>;
}

function InsertDialog({group,cluster,mode,close,done}:{group:Group;cluster:string;mode:"row"|"csv";close:()=>void;done:(message:string)=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const [target,setTarget]=useState(group.sources.length===1?group.sources[0].id:"");
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const [values,setValues]=useState<Record<string,string>>({});
 const [nulls,setNulls]=useState<string[]>([]);
 const [csv,setCsv]=useState<Record<string,string>[]|null>(null);
 useEffect(()=>{ref.current?.showModal()},[]);
 return <dialog ref={ref} className={styles.popup+" "+styles.insertDialog} aria-labelledby="insert-heading" onCancel={e=>{if(busy)e.preventDefault();else close()}}>
  <header><h2 id="insert-heading">{mode==="row"?"Insert row":"Import CSV"}</h2><button type="button" disabled={busy} aria-label="Close insert dialog" onClick={close}>×</button></header>
  <form onSubmit={async e=>{
    e.preventDefault();if(busy||!target)return;
    setBusy(true);setError("");
    try{
      const data=mode==="csv"?csv:[Object.fromEntries(group.columns.filter(c=>values[c.name]!==undefined||nulls.includes(c.name)).map(c=>[c.name,nulls.includes(c.name)?null:values[c.name]]))];
      if(!data?.length)throw Error("Choose CSV data first.");
      const r=await fetch("/api/clusters/"+cluster+"/databases/"+target+"/explore?insert=1",{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({schema:group.schema,table:group.name,rows:data}),signal:AbortSignal.timeout(20000)
      });
      const result=await r.json();if(!r.ok)throw Error(result.error||"Could not confirm insert. Refresh before retrying.");
      done(result.inserted+" "+(result.inserted===1?"row":"rows")+" inserted.");
    }catch(err){setError((err as Error).message);setBusy(false)}
  }}>
    <fieldset className={styles.fields} disabled={busy}>
      <p>{group.schema}.{group.name}</p>
      <label>Database<RoundedSelect value={target} onChange={e=>setTarget(e.target.value)}><option value="" disabled>Choose database</option>
        {group.sources.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
      </RoundedSelect></label>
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
      {error&&<p role="alert">{error}</p>}
    </fieldset>
    <footer><button type="button" disabled={busy} className={base.edit} onClick={close}>Cancel</button>
      <button className={base.primary} disabled={busy||!target||(mode==="csv"&&!csv)}>{busy?"Saving…":mode==="csv"?"Import rows":"Insert row"}</button></footer>
  </form>
 </dialog>;
}
