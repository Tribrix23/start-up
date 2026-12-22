"use client";

import {useEffect,useRef,useState,type ReactNode} from "react";
import {policyDatabaseIDs,type TopologyGraph} from "@/lib/clusters/topology";
import DatabaseProviderIcon from "./database-provider-icon";
import type {GridRow,Group} from "@/lib/clusters/explorer";
import styles from "./explorer-actions.module.css";
import base from "./workspace-policies.module.css";

type Props={group:Group;cluster:string;close:()=>void;done:(message:string)=>void};
export function deleteLabel(n:number){return n===1?"Delete row":"Delete "+n+" rows"}

function Popup({title,busy,close,children}:{title:string;busy:boolean;close:()=>void;children:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null);
  const [closing,setClosing]=useState(false);
  useEffect(()=>{ref.current?.showModal()},[]);
  function dismiss(){
    if(busy||closing)return;
    setClosing(true);
    window.setTimeout(close,matchMedia("(prefers-reduced-motion: reduce)").matches?0:160);
  }
  return <dialog className={styles.popup} ref={ref} aria-labelledby="explorer-popup-title" data-closing={closing}
    onCancel={e=>{e.preventDefault();dismiss()}}>
    <header><h2 id="explorer-popup-title">{title}</h2><button type="button" aria-label="Close" disabled={busy} onClick={dismiss}>×</button></header>
    <div inert={closing} onClick={e=>{if((e.target as HTMLElement).closest("[data-cancel]"))dismiss()}}>{children}</div>
  </dialog>;
}

async function write(cluster:string,id:string,method:string,body:object){
  const response=await fetch("/api/clusters/"+cluster+"/databases/"+id+"/explore",{
    method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)
  });
  const data=await response.json();
  if(!response.ok)throw Error(data.error||"Refresh and verify the change.");
}

export function DeleteRows({group,cluster,close,done,rows}:Props&{rows:GridRow[]}){
  const [busy,setBusy]=useState(false);
  const batches=group.sources.map(source=>({source,managed:rows.some(r=>r.source.id===source.id&&r.managed),tokens:rows.filter(r=>r.source.id===source.id).map(r=>r.token)})).filter(b=>b.tokens.length);
  async function remove(){
    if(busy)return;
    setBusy(true);
    const failures:string[]=[];
    for(const {source,tokens,managed} of batches){
      try{for(const batch of managed?tokens.map(t=>[t]):[tokens])await write(cluster,source.id,"DELETE",{schema:group.schema,table:group.name,tokens:batch});}
      catch(error){failures.push(source.name+" — "+(error as Error).message)}
    }
    done(failures.length?"Check deletion results. "+failures.join(" · "):"Selected rows deleted.");
  }
  return <Popup title={deleteLabel(rows.length)+"?"} busy={busy} close={close}>
    <div className={styles.fields}>
      <strong>{group.schema}.{group.name}</strong>
      {batches.map(({source,tokens})=><div key={source.id}>{source.name} · {tokens.length} selected</div>)}
      <p>Deletion is permanent. For sharded records this removes all replicas. Related records may also be deleted by database constraints.</p>
      {(batches.length>1||rows.length>1)&&<p>Changes may complete independently. A failure won’t reverse completed deletions.</p>}
    </div>
    <footer><button className={base.edit} disabled={busy} data-cancel>Cancel</button><button className={styles.danger} disabled={busy} onClick={remove}>{busy?"Deleting…":deleteLabel(rows.length)}</button></footer>
  </Popup>
}

export function AddColumn({group,cluster,close,done,catalog,managed,selection,databases}:Props&{selection:string;databases:Group["sources"];managed:boolean;catalog:Group[]}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [policy,setPolicy]=useState("");
  const [graph,setGraph]=useState<TopologyGraph|null>(null);
  useEffect(()=>{
    const ctrl=new AbortController();
    fetch("/api/clusters/"+cluster+"/topology",{signal:ctrl.signal,cache:"no-store"}).then(async r=>{
      if(!r.ok) throw Error("Could not load policies.");
      setGraph(await r.json());
    }).catch(()=>{if(!ctrl.signal.aborted)setError("Could not load policies. Reopen to retry.")});
    return ()=>ctrl.abort();
  },[cluster]);
  const selected=new Set((JSON.parse(selection) as Group["sources"]).map(s=>s.id));
  const policies=graph?.edges.filter(e=>!e.draft&&policyDatabaseIDs(e).some(id=>selected.has(id)))??[];
  const chosen=policies.find(e=>e.id===policy);
  const members=chosen?policyDatabaseIDs(chosen):[];
  const source=group.sources.find(s=>members.includes(s.id))?.id??group.sources[0].id;
  const [type,setType]=useState("text");
  const [array,setArray]=useState(false);
  const [mode,setMode]=useState("none");
  const [primary,setPrimary]=useState(false);
  const [check,setCheck]=useState("");
  const [reference,setReference]=useState("");
  const tables=catalog.filter(t=>t.schema==="public"&&t.sources.some(s=>s.id===source));
  const table=tables.find(t=>t.name===reference);
  const hasKey=group.columns.some(c=>c.primary);
  return <Popup title="Add column" close={close} busy={busy}>
    <form onSubmit={async e=>{
      e.preventDefault();
      if(busy||!chosen)return;
      const fields=new FormData(e.currentTarget);
      const column=String(fields.get("column")).trim();
      if(!column||new TextEncoder().encode(column).length>63){setError("Use a name between 1 and 63 bytes.");return}
      setBusy(true);setError("");
      try{
        await write(cluster,source,"PATCH",{schema:group.schema,table:group.name,action:"add",policy,members,column,confirmation:column,
          options:{type,array,primary,nullable:managed||fields.has("nullable"),unique:fields.has("unique"),sensitive:fields.has("sensitive"),
          description:fields.get("description"),defaultMode:mode,value:fields.get("value")??"",reference,
          referenceColumn:fields.get("referenceColumn")??"",check,compare:fields.get("compare")??""}});
        done("Column added.");
      }catch(err){setError((err as Error).message);setBusy(false)}
    }}>
      <fieldset disabled={busy} className={styles.fields}>
        <label>Policy · {group.schema}.{group.name}<select required value={policy} onChange={e=>{setPolicy(e.target.value);setReference("");setError("")}}>
          <option value="" disabled>{!graph?"Loading policies…":policies.length?"Choose policy":"No matching policies"}</option>
          {policies.map(p=><option key={p.id} value={p.id}>{p.name} · {policyDatabaseIDs(p).map(id=>databases.find(d=>d.id===id)?.name??"Disconnected").join(", ")}</option>)}
        </select></label>
        {chosen&&<div className={styles.members}>{members.map(id=>{
          const db=databases.find(d=>d.id===id);
          return <span key={id}><DatabaseProviderIcon adapter={db?.adapter??""} size={15}/>{db?.name??"Disconnected"}{!selected.has(id)&&" · outside selection"}</span>
        })}</div>}
        <p>All policy members receive this column. Missing tables are created empty with the columns and primary key of {group.sources.find(s=>s.id===source)?.name}.</p>
        {managed&&<p>For sharded tables, choose the owning policy. The new column will be nullable on every shard.</p>}
        <label>Name<input required name="column" placeholder="column_name" autoComplete="off"/></label>
        <label>Description (optional)<input name="description" placeholder="What does this column store?"/></label>
        <div className={styles.pair}>
          <label>Data type<select value={type} onChange={e=>{setType(e.target.value);setMode("none");setCheck("")}}>
            {["text","integer","bigint","smallint","numeric","real","double precision","boolean","date","timestamp","timestamptz","uuid","jsonb"].map(t=><option key={t}>{t}</option>)}
          </select></label>
          <label>Default<select disabled={managed} value={mode} onChange={e=>setMode(e.target.value)}>
            <option value="none">No default</option><option value="literal">Literal value</option>
            {!array&&["date","timestamp","timestamptz"].includes(type)&&<option value="now">Current time</option>}
            {!array&&type==="uuid"&&<option value="uuid">Generate UUID</option>}
          </select></label>
        </div>
        {mode==="literal"&&<label>Default value<input name="value" placeholder={array?"{one,two}":"Enter a value"}/></label>}
        <div className={styles.flags}>
          <label><input type="checkbox" disabled={managed} checked={array} onChange={e=>{setArray(e.target.checked);setMode("none");setCheck("")}}/>Array</label>
          <label title={hasKey?"This table already has a primary key":undefined}><input type="checkbox" checked={primary} disabled={managed||hasKey} onChange={e=>setPrimary(e.target.checked)}/>Primary key</label>
          <label><input type="checkbox" name="nullable" disabled={managed||primary} key={String(primary)} defaultChecked={!primary}/>Allow nulls</label>
          <label><input type="checkbox" name="unique" disabled={managed||primary} key={String(primary)} defaultChecked={primary}/>Unique</label>
        </div>
        <div className={styles.pair}>
          <label>Foreign key<select value={reference} onChange={e=>setReference(e.target.value)} disabled={managed||!chosen}>
            <option value="">None</option>{tables.map(t=><option key={t.key}>{t.name}</option>)}
          </select></label>
          {table&&<label>Referenced column<select required name="referenceColumn">{table.columns.map(c=><option key={c.name}>{c.name}</option>)}</select></label>}
        </div>
        <div className={styles.pair}>
          <label>Check constraint<select disabled={managed} value={check} onChange={e=>setCheck(e.target.value)}>
            <option value="">None</option>{["=","<>","<","<=",">",">="].map(op=><option key={op}>{op}</option>)}
            {type==="text"&&!array&&["<","<=",">",">="].map(op=><option key={op} value={"length "+op}>Length {op}</option>)}
          </select></label>
          {check&&<label>Compare with<input required name="compare"/></label>}
        </div>
        <label className={styles.mask}><input type="checkbox" name="sensitive"/>Mask values in Explorer</label>
        <p>Display masking keeps values visible to SQL queries.</p>
        {error&&<span role="alert">{error}</span>}
      </fieldset>
      <footer><button type="button" disabled={busy} className={base.edit} data-cancel>Cancel</button><button disabled={busy||!chosen} className={base.primary}>{busy?"Adding…":"Add column"}</button></footer>
    </form>
  </Popup>
}

export function CellEditor({record,field,rect,group,cluster,close,done}:Props&{record:GridRow;field:number;rect:DOMRect}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [value,setValue]=useState(record.row[field]??"");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [large,expand]=useState(false);
  const column=group.columns[field].name;
  useEffect(()=>{dialog.current?.showModal();dialog.current?.querySelector("textarea")?.select()},[]);
  async function save(next:string|null){
    if(busy)return;
    if(next===record.row[field]){close();return}
    setBusy(true);
    try{
      await write(cluster,record.source.id,"PUT",{schema:group.schema,table:group.name,column,token:record.token,value:next});
      done("Saved");
    }catch(err){setError((err as Error).message);setBusy(false)}
  }
  return <dialog ref={dialog} className={styles.cell} data-large={large} aria-label={"Edit "+column}
    style={large?{}:{left:Math.max(8,Math.min(rect.left,innerWidth-380)),top:Math.max(8,Math.min(rect.top,innerHeight-320))}}
    onCancel={e=>{e.preventDefault();if(!busy)close()}}>
    <header>{record.source.name} · {column}<button type="button" onClick={()=>expand(!large)}>{large?"Shrink":"Expand"}</button></header>
    <textarea aria-label={column} value={value} disabled={busy} placeholder={record.row[field]===null?"NULL":""} onChange={e=>setValue(e.target.value)}
      onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void save(value)}}}/>
    {error&&<p role="alert">{error}</p>}
    <footer><button disabled={busy} onClick={()=>save(null)}>Set to NULL</button>
      <button disabled={busy} onClick={close}>Esc · Cancel</button>
      <button className={base.primary} disabled={busy} onClick={()=>save(value)}>{busy?"Saving…":"↵ Save"}</button>
    </footer>
  </dialog>
}
