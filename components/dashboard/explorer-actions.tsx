"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";

import {useCallback,useEffect,useRef,useState,type ReactNode} from "react";
import {type TopologyGraph} from "@/lib/clusters/topology";
import DatabaseProviderIcon from "./database-provider-icon";
import type {GridRow,Group} from "@/lib/clusters/explorer";
import styles from "./explorer-actions.module.css";
import ActionNotice from "./action-notice";
import ForeignKeyDialog from "./foreign-key-dialog";
import {schemaTargets} from "@/lib/clusters/explorer-targets";
import RoundedSelect from "./rounded-select";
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
    <div inert={closing} onClick={e=>{if((e.target as HTMLElement).closest("[data-cancel]")&&(e.target as HTMLElement).closest("dialog")===ref.current)dismiss()}}>{children}</div>
  </dialog>;
}

async function write(cluster:string,id:string,method:string,body:object){
  const response=await dashboardFetch("/api/clusters/"+cluster+"/databases/"+id+"/explore",{
    method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(method==="PATCH"?85000:20000)
  });
  const data=await response.json();
  if(!response.ok)throw Error(data.error||"Refresh and verify the change.");
  return data as {jobId?:string;state?:string};
}

export function DeleteRows({group,cluster,close,done,rows}:Props&{rows:GridRow[]}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const batches=group.sources.map(source=>({source,managed:rows.some(r=>r.source.id===source.id&&r.managed),tokens:rows.filter(r=>r.source.id===source.id).map(r=>r.token)})).filter(b=>b.tokens.length);
  async function remove(){
    if(busy)return;
    setBusy(true);setError("");
    const failures:string[]=[];
    if(batches.length&&batches.every(batch=>batch.managed)){
      try{
        const result=await write(cluster,batches[0].source.id,"DELETE",{schema:group.schema,table:group.name,tokens:batches[0].tokens,batches:batches.map(batch=>({node:batch.source.id,tokens:batch.tokens}))});
        done(result.jobId&&result.state!=="succeeded"?"Cascade queued. Watch its progress in the workspace.":"Selected rows deleted.");
      }catch(error){setError((error as Error).message);setBusy(false)}
      return;
    }
    let queued=false;
    for(const {source,tokens,managed} of batches){
      try{for(const batch of managed?tokens.map(t=>[t]):[tokens]){const result=await write(cluster,source.id,"DELETE",{schema:group.schema,table:group.name,tokens:batch});queued ||= !!result.jobId&&result.state!=="succeeded";}}
      catch(error){failures.push(source.name+" — "+(error as Error).message)}
    }
    if(failures.length){setError("Check deletion results. "+failures.join(" · "));setBusy(false);return}
    done(queued?"Cascade queued. Watch its progress in the workspace.":"Selected rows deleted.");
  }
  return <Popup title={deleteLabel(rows.length)+"?"} busy={busy} close={close}>
    <div className={styles.fields}>
      <strong>{group.schema}.{group.name}</strong>
      {batches.map(({source,tokens})=><div key={source.id}>{source.name} · {tokens.length} selected</div>)}
      <p>Deletion is permanent. For sharded records this removes all replicas. Related records may also be deleted by database constraints.</p>
      {(batches.length>1||rows.length>1)&&<p>Changes may complete independently. A failure won’t reverse completed deletions.</p>}
    </div>
    <ActionNotice message={error} title="Could not delete records"/>
    <footer><button className={base.edit} disabled={busy} data-cancel>Cancel</button><button className={styles.danger} disabled={busy} onClick={remove}>{busy?"Deleting…":deleteLabel(rows.length)}</button></footer>
  </Popup>
}

type ColumnOptions={CascadeMode?:string;Type:string;Description:string;DefaultMode:string;Value:string;Reference:string;ReferenceColumn:string;OnDelete:string;OnUpdate:string;Check:string;Compare:string;Array:boolean;Primary:boolean;Nullable:boolean;Unique:boolean;Sensitive:boolean};

export function AddColumn({loading=false,loadError,editing,initial,group,cluster,close,done,catalog,managed,selection,databases}:Props&{loading?:boolean;loadError?:string;editing?:string;initial?:ColumnOptions;selection:string;databases:Group["sources"];managed:boolean;catalog:Group[]}){
  const [busy,setBusy]=useState(false);
  const [issue,setIssue]=useState({message:"",sequence:0});
  const error=issue.message;
  const setError=useCallback((message:string)=>setIssue(previous=>({message,sequence:previous.sequence+1})),[]);
  const [policy,setPolicy]=useState("");
  const [graph,setGraph]=useState<TopologyGraph|null>(null);
  useEffect(()=>{
    const ctrl=new AbortController();
    dashboardFetch("/api/clusters/"+cluster+"/topology",{signal:ctrl.signal,cache:"no-store"}).then(async r=>{
      if(!r.ok) throw Error("Could not load policies.");
      setGraph(await r.json());
    }).catch(()=>{if(!ctrl.signal.aborted)setError("Could not load policies. Reopen to retry.")});
    return ()=>ctrl.abort();
  },[cluster,setError]);
  const selectedDatabases=JSON.parse(selection) as Group["sources"];
  const selected=new Set(selectedDatabases.map(db=>db.id));
  const targets=graph?schemaTargets(graph,selectedDatabases,databases):[];
  const chosen=targets.find(t=>t.id===policy)??(targets.length===1?targets[0]:undefined);
  const activePolicy=chosen?.id??"";
  const [columnName,setColumnName]=useState(editing??"");
  const duplicate=group.columns.some(c=>c.name!==editing&&c.name.toLowerCase()===columnName.trim().toLowerCase());
  const members=chosen?.members??[];
  const source=group.sources.find(s=>members.includes(s.id))?.id??group.sources[0].id;
  const [type,setType]=useState(initial?.Type??"text");
  const [array,setArray]=useState(initial?.Array??false);
  const [mode,setMode]=useState(initial?.DefaultMode??"none");
  const [primary,setPrimary]=useState(initial?.Primary??false);
  const [check,setCheck]=useState(initial?.Check??"");
  const [reference,setReference]=useState(initial?.Reference??"");
  const [foreignOpen,setForeignOpen]=useState(false);
  const [referenceColumn,setReferenceColumn]=useState(initial?.ReferenceColumn??"");
  const [onDelete,setOnDelete]=useState(initial?.OnDelete??"NO ACTION");
  const [cascadeMode,setCascadeMode]=useState<"atomic"|"background">(initial?.CascadeMode==="background"?"background":"atomic");
  const [onUpdate,setOnUpdate]=useState(initial?.OnUpdate??"NO ACTION");
  const tables=catalog.filter(t=>t.schema==="public"&&t.sources.some(s=>s.id===source));

  const hasKey=group.columns.some(c=>c.primary);
  return <Popup title={editing?"Edit column":"Add column"} close={close} busy={busy}>
    <form onSubmit={async e=>{
      e.preventDefault();
      if(loading||busy||!chosen||duplicate)return;
      const fields=new FormData(e.currentTarget);
      const column=String(fields.get("column")).trim();
      if(!column||new TextEncoder().encode(column).length>63){setError("Use a name between 1 and 63 bytes.");return}
      if(managed&&!editing&&(array||primary||fields.has("unique")||!fields.has("nullable")||mode!=="none"||check)){
        setError("This sharded table accepts nullable scalar columns without defaults or extra constraints. Clear those options to continue.");return;
      }
      if(reference){
        const target=tables.find(t=>t.name===reference)?.columns.find(c=>c.name===referenceColumn);
        if(target&&type==="uuid"&&!/^uuid$/.test(target.type)){
          setError("The foreign key type does not match public."+reference+"."+referenceColumn+" ("+target.type+"). Choose a compatible data type.");return;
        }
      }
      setBusy(true);setError("");
      try{
        await write(cluster,source,"PATCH",{schema:group.schema,table:group.name,action:editing?"edit":"add",policy:chosen.policy,members,column:editing??column,newName:column,confirmation:editing??column,
          options:{type,array,primary,nullable:fields.has("nullable"),unique:primary?(initial?.Unique??false):fields.has("unique"),sensitive:fields.has("sensitive"),
          description:fields.get("description"),defaultMode:mode,value:fields.get("value")??"",reference,
          referenceColumn,onDelete,onUpdate,cascadeMode,check,compare:fields.get("compare")??""}});
        done(editing?"Column updated.":"Column added.");
      }catch(err){setError((err as Error).message);setBusy(false)}
    }}>
      <div className={styles.formScroll}>
      <fieldset aria-busy={loading} disabled={busy||loading} className={styles.fields+(loading?" "+styles.skeleton:"")}>
        <label>Apply to · {group.schema}.{group.name}<RoundedSelect required value={activePolicy} onChange={e=>{setPolicy(e.target.value);setError("")}}>
          <option value="" disabled>{!graph?"Loading policies…":targets.length?"Choose policy or database":"No matching targets"}</option>
          {targets.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
        </RoundedSelect></label>
        {chosen&&<div className={styles.members}>{members.map(id=>{
          const db=databases.find(d=>d.id===id);
          return <span key={id}><DatabaseProviderIcon adapter={db?.adapter??""} size={15}/>{db?.name??"Disconnected"}{!selected.has(id)&&" · outside selection"}</span>
        })}</div>}
        <p>{chosen?.policy?(editing?"Column changes apply to all members of the chosen policy.":"All members of the chosen policy receive this column. Missing tables are created empty."): "This change applies only to the chosen database."}</p>
        {managed&&<p>{editing?"Description, sensitivity and foreign keys can be updated here. Type and routing changes require a historical-record migration.":"Sharded additions must be nullable scalars without defaults. Foreign keys are checked on every policy member. Cascades use the execution mode chosen in the foreign key dialog."}</p>}
        <label>Name<input required name="column" value={columnName} onChange={e=>{setColumnName(e.target.value);setError("")}} aria-invalid={duplicate} placeholder="column_name" autoComplete="off"/></label>
        {duplicate&&<span role="alert">A column with this name already exists in this table.</span>}
        <div className={styles.privacy}><label className={styles.mask}><input type="checkbox" name="sensitive" defaultChecked={initial?.Sensitive??false}/>Mark as sensitive</label><p>Mask this column’s values in Explorer.</p></div>
        <label>Description (optional)<input name="description" defaultValue={initial?.Description??""} placeholder="What does this column store?"/></label>
        <div className={styles.pair}>
          <label>Data type<RoundedSelect value={type} onChange={e=>{setType(e.target.value);setMode("none");setCheck("")}}>
            {(initial&&!["text","integer","bigint","smallint","numeric","real","double precision","boolean","date","timestamp","timestamptz","uuid","jsonb"].includes(initial.Type))&&<option>{initial.Type}</option>}
            {["text","integer","bigint","smallint","numeric","real","double precision","boolean","date","timestamp","timestamptz","uuid","jsonb"].map(t=><option key={t}>{t}</option>)}
          </RoundedSelect></label>
          <label>Default<RoundedSelect value={mode} onChange={e=>setMode(e.target.value)}>
            {initial?.DefaultMode==="expression"&&<option value="expression">Existing expression</option>}<option value="none">No default</option><option value="literal">Literal value</option>
            {!array&&["date","timestamp","timestamptz"].includes(type)&&<option value="now">Current time</option>}
            {!array&&type==="uuid"&&<option value="uuid">Generate UUID</option>}
          </RoundedSelect></label>
        </div>
        {(mode==="literal"||mode==="expression")&&<label>Default value<input name="value" defaultValue={initial?.Value??""} readOnly={mode==="expression"} placeholder={array?"{one,two}":"Enter a value"}/></label>}
        <div className={styles.flags}>
          <label><input type="checkbox" checked={array} onChange={e=>{setArray(e.target.checked);setMode("none");setCheck("")}}/>Array</label>
          <label><input type="checkbox" checked={primary} onChange={e=>setPrimary(e.target.checked)}/>Primary key</label>
          <label><input type="checkbox" name="nullable" disabled={primary} key={String(primary)} defaultChecked={initial?.Nullable??!primary}/>Allow nulls</label>
          <label><input type="checkbox" name="unique" disabled={primary} key={String(primary)} defaultChecked={initial?.Unique??primary}/>Unique</label>
        </div>
        {hasKey&&primary&&!initial?.Primary&&<p>This adds the column to the existing primary key, creating a composite key. Referencing constraints may prevent the change.</p>}
        <div className={styles.foreignSummary}>
          <strong>Foreign key</strong>
          {reference&&<div><span>public.{reference} → {referenceColumn}</span><small>On delete: {onDelete.toLowerCase()} · On update: {onUpdate.toLowerCase()}</small>{managed&&([onDelete,onUpdate].some(action=>["CASCADE","SET NULL","SET DEFAULT"].includes(action)))&&<small>Execution: {cascadeMode==="atomic"?"Atomic":"Background with recovery"}</small>}</div>}
          <button type="button" disabled={!chosen} className={base.edit} onClick={()=>setForeignOpen(true)}>{reference?"Edit foreign key":"Add foreign key"}</button>
          {reference&&<button type="button" className={styles.removeForeign} onClick={()=>{setReference("");setReferenceColumn("");setOnDelete("NO ACTION");setOnUpdate("NO ACTION")}}>Remove foreign key</button>}
        </div>
        <div className={styles.pair}>
          <label>Check constraint<RoundedSelect value={check} onChange={e=>setCheck(e.target.value)}>
            {initial?.Check==="expression"&&<option value="expression">Existing check expression</option>}<option value="">None</option>{["=","<>","<","<=",">",">="].map(op=><option key={op}>{op}</option>)}
            {type==="text"&&!array&&["<","<=",">",">="].map(op=><option key={op} value={"length "+op}>Length {op}</option>)}
          </RoundedSelect></label>
          {check&&<label>Compare with<input required name="compare" defaultValue={initial?.Compare??""} readOnly={check==="expression"}/></label>}
        </div>
      </fieldset>
      </div>
      <ActionNotice sequence={issue.sequence} message={error||loadError||""} title={editing?"Could not update column":"Could not add column"}/>
      <footer><button type="button" disabled={busy} className={base.edit} data-cancel>Cancel</button><button disabled={loading||busy||!chosen||duplicate||!columnName.trim()} className={base.primary}>{busy?"Saving…":editing?"Save changes":"Add column"}</button></footer>
    </form>
    {foreignOpen&&<ForeignKeyDialog coordinated={managed} tables={tables} value={{reference,referenceColumn,onDelete,onUpdate,cascadeMode}} close={()=>setForeignOpen(false)}
      apply={next=>{setReference(next.reference);setReferenceColumn(next.referenceColumn);setOnDelete(next.onDelete);setOnUpdate(next.onUpdate);setCascadeMode(next.cascadeMode??"atomic");setForeignOpen(false)}}/>}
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
      const result=await write(cluster,record.source.id,"PUT",{schema:group.schema,table:group.name,column,token:record.token,value:next});
      done(result.jobId&&result.state!=="succeeded"?"Cascade queued. Watch its progress in the workspace.":"Saved");
    }catch(err){setError((err as Error).message);setBusy(false)}
  }
  return <dialog ref={dialog} className={styles.cell} data-large={large} aria-label={"Edit "+column}
    style={large?{}:{left:Math.max(8,Math.min(rect.left,innerWidth-380)),top:Math.max(8,Math.min(rect.top,innerHeight-320))}}
    onCancel={e=>{e.preventDefault();if(!busy)close()}}>
    <header>{record.source.name} · {column}<button type="button" onClick={()=>expand(!large)}>{large?"Shrink":"Expand"}</button></header>
    <textarea aria-label={column} value={value} disabled={busy} placeholder={record.row[field]===null?"NULL":""} onChange={e=>setValue(e.target.value)}
      onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void save(value)}}}/>
    <ActionNotice message={error} title="Could not save cell"/>
    <footer><button disabled={busy} onClick={()=>save(null)}>Set to NULL</button>
      <button disabled={busy} onClick={close}>Esc · Cancel</button>
      <button className={base.primary} disabled={busy} onClick={()=>save(value)}>{busy?"Saving…":"↵ Save"}</button>
    </footer>
  </dialog>
}

export function EditColumn(props:Omit<Parameters<typeof AddColumn>[0],"initial"|"editing">&{column:string}){
 const [options,setOptions]=useState<ColumnOptions|null>(null),[error,setError]=useState("");
 useEffect(()=>{
  const ctrl=new AbortController();
  dashboardFetch("/api/clusters/"+props.cluster+"/databases/"+props.group.sources[0].id+"/explore",{
   method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({schema:props.group.schema,table:props.group.name,describe:props.column}),signal:ctrl.signal
  }).then(async r=>{const data=await r.json();if(!r.ok)throw Error(data.error||"Could not load column");setOptions(data)}).catch(e=>{if(!ctrl.signal.aborted)setError(e.message)});
  return ()=>ctrl.abort();
 },[props.cluster,props.group,props.column]);
 return <AddColumn key={options?"ready":"loading"} {...props} loading={!options} loadError={error} editing={props.column} initial={options??undefined}/>;
}
