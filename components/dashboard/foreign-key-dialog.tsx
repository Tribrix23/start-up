"use client";
import {useEffect,useRef,useState} from "react";
import type {Group} from "@/lib/clusters/explorer";
import RoundedSelect from "./rounded-select";
import styles from "./explorer-actions.module.css";
import base from "./workspace-policies.module.css";

export type ForeignKeyValue={reference:string;referenceColumn:string;onDelete:string;onUpdate:string;cascadeMode?:"atomic"|"background"};
const actions=[
 ["NO ACTION","No action","Reject a change that would leave an invalid reference. Deferred constraints are checked at the end of the transaction."],
 ["RESTRICT","Restrict","Reject the change immediately when matching references exist."],
 ["CASCADE","Cascade","Propagate updates to referencing values, or delete referencing rows when the referenced row is deleted."],
 ["SET NULL","Set null","Set referencing values to NULL. The column must allow nulls."],
 ["SET DEFAULT","Set default","Set referencing values to their default. The default must satisfy the foreign key."],
] as const;

export default function ForeignKeyDialog({tables,value,close,apply,coordinated=false}:{coordinated?:boolean;tables:Group[];value:ForeignKeyValue;close:()=>void;apply:(next:ForeignKeyValue)=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const [draft,setDraft]=useState(value);
 const [closing,setClosing]=useState(false);
 const table=tables.find(t=>t.name===draft.reference);
 useEffect(()=>{ref.current?.showModal()},[]);
 function dismiss(){setClosing(true);setTimeout(close,matchMedia("(prefers-reduced-motion:reduce)").matches?0:160)}
 const candidates=[...new Map(tables.map(t=>[t.name,t])).values()];
 return <dialog ref={ref} className={styles.popup+" "+styles.foreignDialog} data-closing={closing} aria-labelledby="foreign-key-heading"
   onCancel={e=>{e.preventDefault();dismiss()}}>
   <header><h2 id="foreign-key-heading">Foreign key</h2><button type="button" aria-label="Close foreign key dialog" onClick={dismiss}>×</button></header>
   <div className={styles.fields}>
     <p>Link this column to a primary or unique column in a public table. The reference must be valid in every policy database.</p>
     <label>Referenced table<RoundedSelect value={draft.reference} onChange={e=>setDraft({...draft,reference:e.target.value,referenceColumn:""})}>
       <option value="" disabled>Choose table</option>
       {candidates.map(t=><option key={t.key} value={t.name}>public.{t.name}</option>)}
     </RoundedSelect></label>
     <label>Referenced column<RoundedSelect value={draft.referenceColumn} disabled={!table} onChange={e=>setDraft({...draft,referenceColumn:e.target.value})}>
       <option value="" disabled>Choose column</option>
       {table?.columns.map(c=><option key={c.name} value={c.name}>{c.name}{c.primary?" · PK":""} · {c.type}</option>)}
     </RoundedSelect></label>
     <hr/>
     <strong>Referential actions</strong>
     {(["onDelete","onUpdate"] as const).map(field=><label key={field}>{field==="onDelete"?"When the referenced row is deleted":"When the referenced key is updated"}
       <RoundedSelect value={draft[field]} onChange={e=>setDraft({...draft,[field]:e.target.value})}>
         {actions.map(([value,label])=><option key={value} value={value}>{label}</option>)}
       </RoundedSelect>
       <small>{actions.find(a=>a[0]===draft[field])?.[2]}</small>
     </label>)}
     {coordinated&&([draft.onDelete,draft.onUpdate].some(action=>["CASCADE","SET NULL","SET DEFAULT"].includes(action)))&&<label>Cascade execution<RoundedSelect value={draft.cascadeMode??"atomic"} onChange={e=>setDraft({...draft,cascadeMode:e.target.value as "atomic"|"background"})}><option value="atomic">Atomic</option><option value="background">Background</option></RoundedSelect><small>{(draft.cascadeMode??"atomic")==="atomic"?"The parent and affected records commit together. Every database must support coordinated transactions; compatibility is checked when saving.":"The operation is queued. Progress is shown in the workspace and interrupted work retries automatically. Records may be temporarily unavailable while it completes."}</small></label>}
     <p>Applying configures the column form. The constraint is saved when you save the column.</p>
   </div>
   <footer><button type="button" className={base.edit} onClick={dismiss}>Cancel</button>
     <button type="button" className={base.primary} disabled={!draft.reference||!draft.referenceColumn}
       onClick={()=>apply(draft)}>Apply foreign key</button></footer>
 </dialog>;
}
