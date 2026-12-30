"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";
import ActionNotice from "./action-notice";

import {useRef,useState,useEffect,useId} from "react";
import {ArrowUp,ArrowDown,CaretDown,Copy,PencilSimple,Lock,Trash,X} from "@phosphor-icons/react";
import {parseFilter,operators,type RowFilter,type RowSort} from "@/lib/clusters/explorer-filters";
import type {Column,Group} from "@/lib/clusters/explorer";
import {type TopologyGraph} from "@/lib/clusters/topology";
import {schemaTargets} from "@/lib/clusters/explorer-targets";
import RoundedSelect from "./rounded-select";
import DatabaseProviderIcon from "./database-provider-icon";
import styles from "./explorer-controls.module.css";
import base from "./workspace-policies.module.css";

export function FilterBar({group,filters,apply,loading}:{group:Group;filters:RowFilter[];apply:(next:RowFilter[])=>void;loading:boolean}){
  const input=useRef<HTMLInputElement>(null);
  const list=useRef<HTMLDivElement>(null);
  const id=useId();
  const [draft,setDraft]=useState("");
  const [open,setOpen]=useState(false);
  const [index,highlight]=useState(0);
  const [error,setError]=useState("");
  const names=["@database",...group.columns.map(c=>c.name)];
  const field=names.find(n=>draft===n+" ");
  const options=field?operators.map(([op,label])=>({label,value:op})):names.filter(n=>n.toLowerCase().includes(draft.trim().toLowerCase())).map(n=>({label:n==="@database"?"Database":n,value:n}));
  const show=open&&options.length>0;
  function update(value:string){
    setDraft(value);setError("");highlight(0);setOpen(true);
  }
  function submit(text:string){
    const filter=parseFilter(text.replace(/^database(?=\s|[=<>!])/i,"@database"),names);
    if(!filter){setError('Enter a column, operator and value, such as name="Stapler 89".');return;}
    if(filters.length>=32){setError("Remove a filter before adding another.");return;}
    if(!filters.some(f=>f.column===filter.column&&f.op===filter.op&&f.value===filter.value))apply([...filters,filter]);
    update("");setOpen(false);
  }
  function pick(value:string){
    if(field && value.startsWith("IS "))submit(draft+value);
    else update((field?draft:"")+value+" ");
    input.current?.focus();
  }
  function move(next:number){
    highlight(next);
    list.current?.children[next]?.scrollIntoView({block:"nearest"});
  }
  return <div className={styles.bar} aria-busy={loading}>
    <svg className={styles.search} viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="9" cy="9" r="6.5"/><path d="M14 14l4 4"/>
    </svg>
    {filters.map((filter,i)=><span className={styles.chip} key={i}>
      <span>{filter.column==="@database"?"Database":filter.column} {filter.op} <strong>{filter.value}</strong></span>
      <button aria-label={"Remove filter "+filter.column} onClick={()=>{setError("");apply(filters.filter((_,j)=>j!==i))}}><X size={12}/></button>
    </span>)}
    {field&&<span className={styles.chip}>{field}<button aria-label="Cancel filter" onClick={()=>{update("");input.current?.focus()}}><X size={12}/></button></span>}
    <div className={styles.entry}>
      <input ref={input} role="combobox" aria-label="Filter rows" aria-expanded={show} aria-controls={id}
        aria-activedescendant={show?id+index:undefined} autoComplete="off" spellCheck={false}
        placeholder={field?"Choose comparison…":filters.length?"Add more filters…":"Filter by "+names.slice(0,3).join(", ")+"…"}
        value={field?"":draft} onChange={e=>update((field?draft:"")+e.target.value)} onBlur={()=>setOpen(false)}
        onClick={()=>setOpen(true)} onFocus={()=>setOpen(true)}
        onKeyDown={e=>{
          if(e.key==="Escape"){setOpen(false);setError("");}
          if(field&&e.key==="Backspace"){e.preventDefault();update("")}
          if(show&&(e.key==="ArrowDown"||e.key==="ArrowUp")){
            e.preventDefault();move((index+(e.key==="ArrowDown"?1:-1)+options.length)%options.length);
          }
          if(e.key==="Enter"){
            e.preventDefault();
            if(show&&options[index])pick(options[index].value);else if(draft.trim())submit(draft);
          }
        }}/>
      <div ref={list} id={id} role="listbox" aria-label={field?"Operators":"Columns"} className={styles.options} data-show={show}>
        {options.map((opt,i)=><div role="option" id={id+i} key={opt.value} aria-selected={index===i}
          onMouseEnter={()=>highlight(i)} onMouseDown={e=>e.preventDefault()} onClick={()=>pick(opt.value)}>
          {opt.label}{field&&<code>{opt.value}</code>}
        </div>)}
      </div>
    </div>
    {error&&<small role="alert">{error}</small>}
  </div>;
}

export type Edit = {column:string;action:"rename"|"drop"};
export function ColumnMenu({column,sort,onSort,frozen,onFreeze,onEdit,canEdit}:{
  column:Column;sort:RowSort|null;onSort:(s:RowSort|null)=>void;frozen:boolean;onFreeze:()=>void;
  onEdit:(edit:Edit)=>void;canEdit:boolean;
}){
  const menu=useRef<HTMLDivElement>(null);
  const [copy,setCopy]=useState("Copy name");
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    if(!open)return;
    const el=menu.current;
    const close=(e:Event)=>{if(!el?.contains(e.target as Node))el?.hidePopover()};
    window.addEventListener("scroll",close,true);window.addEventListener("resize",close);
    return ()=>{window.removeEventListener("scroll",close,true);window.removeEventListener("resize",close)};
  },[open]);
  const selected=sort?.column===column.name;
  const reason=canEdit?undefined:"Primary-key columns and system schemas cannot be changed here.";
  return <>
    <button className={styles.trigger} aria-expanded={open} aria-label={"Column options for "+column.name}
      onClick={e=>{
        const el=menu.current!;
        if(el.matches(":popover-open")){el.hidePopover();return}
        const rect=e.currentTarget.getBoundingClientRect();
        el.style.left=Math.max(8,Math.min(rect.left,window.innerWidth-222))+"px";
        el.style.top=Math.max(8,Math.min(rect.bottom+5,window.innerHeight-270))+"px";
        el.showPopover();el.querySelector("button")?.focus({preventScroll:true});
      }}>
      <strong>{column.name}</strong>{column.primary&&<b>PK</b>}{column.foreign&&<b title={"Foreign key"+(column.foreignSources?.length?" · "+column.foreignSources.join(", "):"")}>FK</b>}<span>{column.type}</span>
      {selected?(sort.desc?<ArrowDown size={14}/>:<ArrowUp size={14}/>):<CaretDown size={13}/>}
    </button>
    <div ref={menu} popover="auto" className={styles.actions} onToggle={e=>setOpen(e.currentTarget.matches(":popover-open"))}>
      {[false,true].map(desc=><button key={String(desc)} onClick={()=>{menu.current?.hidePopover();onSort({column:column.name,desc})}}>
        {desc?<ArrowDown/>:<ArrowUp/>}Sort {desc?"descending":"ascending"}
      </button>)}
      {selected&&<button onClick={()=>{menu.current?.hidePopover();onSort(null)}}><X/>Clear sort</button>}
      <hr/>
      <button onClick={async()=>{
        try{await navigator.clipboard.writeText(column.name);setCopy("Copied");}catch{setCopy("Copy unavailable")}
        setTimeout(()=>setCopy("Copy name"),1400);
      }}><Copy/>{copy}</button>
      <button disabled={!canEdit} title={reason} onClick={()=>{menu.current?.hidePopover();onEdit({column:column.name,action:"rename"})}}><PencilSimple/>Edit column</button>
      <button onClick={()=>{menu.current?.hidePopover();onFreeze()}}><Lock/>{frozen?"Unfreeze":"Freeze"} column</button>
      <hr/>
      <button disabled={!canEdit} title={reason} className={styles.danger} onClick={()=>{menu.current?.hidePopover();onEdit({column:column.name,action:"drop"})}}><Trash/>Delete column</button>
    </div>
  </>;
}

export function ColumnDialog({edit,group,cluster,close,refresh,databases,selection}:{databases:Group["sources"];selection:string;edit:Edit;group:Group;cluster:string;close:()=>void;refresh:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [name,setName]=useState(edit.column);
  const [graph,setGraph]=useState<TopologyGraph|null>(null);
  const [policy,setPolicy]=useState("");
  useEffect(()=>{
    const ctrl=new AbortController();
    dashboardFetch("/api/clusters/"+cluster+"/topology",{signal:ctrl.signal,cache:"no-store"}).then(async r=>{
      if(!r.ok)throw Error("Could not load policies.");
      setGraph(await r.json());
    }).catch(err=>{if(!ctrl.signal.aborted)setError(err.message)});
    return ()=>ctrl.abort();
  },[cluster]);
  const targets=graph?schemaTargets(graph,JSON.parse(selection),databases):[];
  const chosen=targets.find(t=>t.id===policy)??(targets.length===1?targets[0]:undefined);
  const members=chosen?.members??[];
  const duplicate=name!==edit.column&&group.columns.some(c=>c.name.toLowerCase()===name.trim().toLowerCase());
  const drop=edit.action==="drop";
  const [confirmation,confirm]=useState("");
  useEffect(()=>{dialog.current?.showModal()},[]);
  return <dialog className={styles.dialog} ref={dialog} onCancel={e=>{if(busy)e.preventDefault();else close()}} aria-labelledby="column-heading">
    <form onSubmit={async e=>{
      e.preventDefault();
      if(busy||!chosen||duplicate||confirmation!==edit.column)return;
      setBusy(true);
      try{
        const r=await dashboardFetch("/api/clusters/"+cluster+"/databases/"+(members[0]??group.sources[0].id)+"/explore",{
          method:"PATCH",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({...edit,schema:group.schema,table:group.name,newName:name.trim(),confirmation,policy:chosen.policy,members})
        });
        if(!r.ok)throw Error((await r.json()).error||"Could not change column.");
        refresh();
      }catch(err){setError((err as Error).message);setBusy(false)}
    }}>
      <h2 id="column-heading">{drop?"Delete":"Rename"} column “{edit.column}”?</h2>
      <p>{group.schema}.{group.name}</p>
      <label>Apply to<RoundedSelect value={chosen?.id??""} onChange={e=>{setPolicy(e.target.value);setError("")}}>
        <option value="" disabled>{graph?"Choose policy or database":"Loading targets…"}</option>
        {targets.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
      </RoundedSelect></label>
      <div className={styles.policyMembers}>{members.map(id=>{
        const db=databases.find(d=>d.id===id);
        return <span key={id}><DatabaseProviderIcon adapter={db?.adapter??""} size={16}/>{db?.name??"Disconnected"}</span>;
      })}</div>
      <p>{chosen?.policy?"The change applies to every member of the chosen policy.":"The change applies only to the chosen database."} A missing table or column must be resolved first.</p>
      <p>{drop?"This permanently removes all values in this column and associated indexes and constraints.":"Queries using the old name may stop working."}</p>
      {!drop&&<label>New name<input required value={name} onChange={e=>setName(e.target.value)}/></label>}
      <label><span>Type <strong>{edit.column}</strong> to confirm</span><input required autoComplete="off" value={confirmation} onChange={e=>confirm(e.target.value)}/></label>
      {duplicate&&<p role="alert">A column with this name already exists.</p>}
      <ActionNotice message={error} title="Could not apply change"/>
      <div className={styles.dialogActions}><button type="button" disabled={busy} className={base.edit} onClick={close}>Cancel</button>
      <button className={drop?styles.delete:base.primary} disabled={busy||!chosen||duplicate||confirmation!==edit.column||(!drop&&(!name.trim()||name===edit.column))}>{busy?"Saving…":drop?"Delete column":"Rename column"}</button></div>
    </form>
  </dialog>
}
