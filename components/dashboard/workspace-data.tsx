"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowsClockwise, CaretDown, Database, MagnifyingGlass, Table as TableIcon } from "@phosphor-icons/react";
import DatabaseProviderIcon from "./database-provider-icon";
import {databaseProviderLabels, type RegisteredDatabase } from "@/lib/clusters/database-overview";
import InsertMenu from "./explorer-insert";
import {EditColumn,CellEditor,AddColumn,DeleteRows,deleteLabel} from "./explorer-actions";
import { mergePage, type Positions, alignRows, groupTables, type Group, type Page, type Source, type Table } from "@/lib/clusters/explorer";
import {ColumnDialog,ColumnMenu,FilterBar,type Edit} from "./explorer-controls";
import {matchesDatabase,type RowFilter,type RowSort} from "@/lib/clusters/explorer-filters";
import WorkspaceTabs from "./workspace-tabs";
import base from "./workspace-policies.module.css";
import styles from "./workspace-data.module.css";

type Props = { clusterId: string; databases: RegisteredDatabase[] | null; databasesHref: string };

async function read<T>(cluster: string, id: string, body: object, signal: AbortSignal): Promise<T> {
  const response = await fetch("/api/clusters/"+cluster+"/databases/"+id+"/explore", {
    method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(19000)]), cache: "no-store"
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || "Database unavailable.");
  return result;
}

async function collect<T>(sources: Source[], load: (source: Source) => Promise<T>, signal: AbortSignal) {
  const items: {source: Source; value: T}[] = [];
  const errors: string[] = [];
  for (let i=0; i<sources.length && !signal.aborted; i+=4) {
    const batch = sources.slice(i,i+4);
    const results = await Promise.allSettled(batch.map(load));
    results.forEach((result,index) => {
      const source = batch[index];
      if (result.status === "fulfilled") items.push({source, value: result.value});
      else errors.push(source.name + " — " + (result.reason instanceof Error ? result.reason.message : "Read failed"));
    });
  }
  return {items, errors};
}

function Picker({databases, databasesHref, selected, setSelected, sql=false}:Omit<Props,"clusterId">&{selected:string[];setSelected:(ids:string[])=>void;sql?:boolean}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const active = (databases ?? []).filter(db => selected.includes(db.id) && db.adapter !== "mongo");

  useEffect(() => {
    function outside(event: PointerEvent) {
      if (menu.current && !menu.current.contains(event.target as Node)) menu.current.open=false;
    }
    document.addEventListener("pointerdown",outside);
    return () => document.removeEventListener("pointerdown",outside);
  }, []);

  return <details ref={menu} className={styles.picker} onKeyDown={e=>{
          if(e.key==="Escape"){e.currentTarget.open=false;e.currentTarget.querySelector("summary")?.focus();}
        }}>
          <summary aria-label={sql?"SQL targets":"Explorer databases"}>{active.length>0&&active.every(db=>db.adapter===active[0].adapter)?<DatabaseProviderIcon adapter={active[0].adapter} size={16}/>:<Database size={16}/>}<span>{active.length===1?active[0].name:active.length?active.length+" databases":"Select databases"}</span><CaretDown size={14}/></summary>
          <div className={styles.menu}>
            <header>{sql?"Run query on":"Databases"}<button onClick={()=>setSelected([])}>Clear</button></header>
            {databases?.map(db=><label key={db.id}>
              <input type="checkbox" disabled={db.adapter==="mongo"} checked={selected.includes(db.id)}
                onChange={e=>setSelected(e.target.checked?[...selected,db.id]:selected.filter(id=>id!==db.id))}/>
              <DatabaseProviderIcon adapter={db.adapter} size={19}/><span>{db.name}<small>{db.adapter==="mongo"?"MongoDB · unsupported":[databaseProviderLabels[db.adapter]??db.adapter,db.region].filter(Boolean).join(" · ")}</small></span>
            </label>)}
            <Link href={databasesHref}>Connect database</Link>
          </div>
        </details>;
}

export default function WorkspaceData({clusterId, databases, databasesHref}: Props) {
  const [selected, setSelected] = useState<string[]>([]);
  const [revision, refresh] = useState(0);
  const active = (databases ?? []).filter(db => selected.includes(db.id) && db.adapter !== "mongo");
  const selection = JSON.stringify(active.map(({id,name,adapter}) => ({id,name,adapter})));

  return <div className={base.policies+" "+styles.workspace}>
    <header className={base.header}>
      <div><h1>Data Workspace</h1><p>Browse rows across databases and compare table structures.</p></div>
      <div className={styles.tools}>
        <Picker databases={databases} databasesHref={databasesHref} selected={selected} setSelected={setSelected}/>
        <button className={base.edit} disabled={!active.length} aria-label="Refresh Explorer" title="Refresh Explorer" onClick={()=>refresh(n=>n+1)}><ArrowsClockwise size={16}/></button>
      </div>
    </header>
    <Explorer refresh={()=>refresh(n=>n+1)} databases={databases} databasesHref={databasesHref} revision={revision} selection={selection} cluster={clusterId} empty={
      !databases?<Skeleton/>:!databases.length?<Link className={base.primary} href={databasesHref}>Connect database</Link>:"Select one or more databases to browse their tables."
    }/>
  </div>;
}

function Explorer({refresh,revision,selection,cluster,empty,databases,databasesHref}:Omit<Props,"clusterId">&{refresh:()=>void;revision:number;selection:string;cluster:string;empty:React.ReactNode}) {
  const [loaded,setCatalog]=useState<{revision:number;selection:string;groups:Group[]; errors:string[]}|null>(null);
  const catalog=loaded?.revision===revision&&loaded.selection===selection?loaded:null;
  const [filter,setFilter]=useState("");
  const [schema,setSchema]=useState("");
  const [key,choose]=useState("");
  useEffect(()=>{
    const controller=new AbortController();
    const sources: Source[]=JSON.parse(selection);
    void collect(sources, db=>read<Table[]>(cluster,db.id,{},controller.signal),controller.signal).then(({items,errors})=>{
      if(!controller.signal.aborted) setCatalog({revision,selection,groups:groupTables(items.map(({source,value})=>({source,tables:value}))),errors});
    });
    return ()=>controller.abort();
  },[cluster,selection,revision]);

  const groups=catalog?.groups??[];
  const schemas=[...new Set(groups.map(t=>t.schema))];
  const current=schemas.includes(schema)?schema: (schemas.includes("public")?"public":schemas[0]);
  const visible=groups.filter(t=>t.schema===current && (t.schema+"."+t.name+" "+t.sources.map(s=>s.name).join(" ")).toLowerCase().includes(filter.trim().toLowerCase()));
  const table=visible.find(t=>t.key===key)??visible[0];

  const placeholder=selection==="[]"?empty:!groups.length?"No readable tables found.":"No matching tables.";
  const panel=(view:string)=> <div className={styles.body}>
    {!!catalog?.errors.length&&<div role="alert" className={styles.warning}>{catalog.errors.join(" · ")}</div>}
    {groups.length>0?<div className={styles.layout}>
      <aside>
        <SchemaPicker schemas={schemas} current={current} groups={groups} onChange={name=>{setSchema(name);setFilter("");choose("")}}/>
        <label><MagnifyingGlass size={15}/><input type="search" aria-label="Filter tables" placeholder="Filter tables…" value={filter} onChange={e=>setFilter(e.target.value)}/></label>
        <div className={styles.entries}>
          {visible.map(t=><button key={t.key} aria-pressed={t===table} onClick={()=>choose(t.key)}>
            <TableIcon size={16}/><span>{t.name}<small>{t.sources.map(s=>s.name).join(", ")}</small></span>
          </button>)}
        </div>
      </aside>
      {table?<div className={styles.content}>
        {view==="schema"&&<header><strong>{table.schema}.{table.name}</strong><span>{table.columns.length} columns · {table.sources.map(s=>s.name).join(", ")}</span></header>}
        {view==="explorer"?<Rows databases={databases??[]} selection={selection} catalog={groups} refresh={refresh} key={table.key} group={table} cluster={cluster}/>:
          <div className={styles.scroll}><table><thead><tr><th>Column</th><th>Type</th><th>Primary key in all sources</th></tr></thead><tbody>
            {table.columns.map(c=><tr key={c.name}><td>{c.name}</td><td>{c.type}</td><td>{c.primary?"Yes":"—"}</td></tr>)}
          </tbody></table></div>}
      </div>:selection!=="[]"&&!catalog?<Skeleton/>:<div className={styles.message}>{placeholder}</div>}
    </div>:<div className={styles.message}>{placeholder}</div>}
  </div>;
  return <WorkspaceTabs label="Data workspace tools" items={["Explorer","SQL","Schema"].map(label=>({
    id:label.toLowerCase(),label,className:styles.panel,content:label==="SQL"?<Runner cluster={cluster} databases={databases} databasesHref={databasesHref} table={table} initial={JSON.parse(selection)}/>:panel(label.toLowerCase())
  }))}/>;
}

function Rows({group,cluster,refresh,catalog,databases,selection}:{databases:RegisteredDatabase[];selection:string;catalog:Group[];group:Group;cluster:string;refresh:()=>void;}) {
  const [query,updateQuery]=useState<{page:number;filters:RowFilter[];sort:RowSort|null}>({page:0,filters:[],sort:null});
  const {page,filters,sort}=query;
  const [frozen,freeze]=useState<string|null>(null);
  const [edit,setEdit]=useState<Edit|null>(null);
  const [history,setHistory]=useState<Positions[]>([{}]);
  const [selected,select]=useState<number[]>([]);
  const [popup,show]=useState<"add"|"delete"|null>(null);
  const [notice,setNotice]=useState("");
  const [cell,setCell]=useState<{index:number;field:number;rect:DOMRect}|null>(null);
  function setQuery(next:typeof query){
    select([]);setHistory([{}]);updateQuery(next);
  }
  const positions=history[page];
  const [loaded,setLoaded]=useState<{query:typeof query;data:Awaited<ReturnType<typeof collect<Page>>>}|null>(null);
  const result=loaded?.query===query?loaded.data:null;
  const order=group.columns.map((c,i)=>({c,i})).sort((a,b)=>Number(b.c.name===frozen)-Number(a.c.name===frozen));
  const scroller=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    scroller.current?.scrollTo(0,0);
    const controller=new AbortController();
    const sources=group.sources.filter(db=>filters.filter(f=>f.column==="@database").every(f=>matchesDatabase(db.name,f)));
    void collect(sources,async db=>{
      const data=await read<Page>(cluster,db.id,{schema:group.schema,table:group.name,page,filters:filters.filter(f=>f.column!=="@database"),sort,offset:positions[db.id]??0},controller.signal);
      return {...data,rows:alignRows(group,data)};
    },controller.signal).then(data=>{if(!controller.signal.aborted)setLoaded({query,data})});
    return ()=>controller.abort();
  },[cluster,group,page,filters,sort,query,positions]);
  const {rows,next,more}=mergePage(result?.items??[],group,sort,positions);
  const count=rows.length;
  const managed=result?.items.some(item=>item.value.managed);
  const selectable=group.schema==="public"&&rows.every(r=>r.token);
  function change(target:number){
    select([]);
    if(target>page)setHistory([...history.slice(0,page+1),next]);
    updateQuery({...query,page:target});
  }
  return <>
    <div className={styles.rowToolbar}>
    <FilterBar group={group} filters={filters} loading={!result} apply={next=>setQuery({page:0,filters:next,sort})}/>
    <InsertMenu group={group} cluster={cluster} addColumn={()=>show("add")} done={message=>{setNotice(message);setQuery({...query,page:0})}}/>
    {!!selected.length&&<button className={styles.removeRows} onClick={()=>show("delete")}>{deleteLabel(selected.length)}</button>}
    </div>
    {popup==="delete"&&<DeleteRows rows={selected.map(i=>rows[i])} group={group} cluster={cluster} close={()=>show(null)} done={message=>{
      show(null);setNotice(message);setQuery({...query,page:0});
    }}/>}
    {popup==="add"&&<AddColumn databases={databases} selection={selection} managed={!!managed} catalog={catalog} group={group} cluster={cluster} close={()=>show(null)} done={()=>{show(null);refresh()}}/>}
    {cell&&<CellEditor group={group} cluster={cluster} record={rows[cell.index]} field={cell.field} rect={cell.rect}
      close={()=>setCell(null)} done={()=>{setCell(null);select([]);updateQuery({...query})}}/>}
    {notice&&<div className={styles.warning} role="status">{notice} <button onClick={()=>setNotice("")}>Dismiss</button></div>}
    {edit?.action==="rename"?<EditColumn column={edit.column} databases={databases} selection={selection} managed={!!managed} catalog={catalog} group={group} cluster={cluster} close={()=>setEdit(null)} done={()=>{setEdit(null);refresh()}}/>:edit&&<ColumnDialog databases={databases} selection={selection} edit={edit} group={group} cluster={cluster} close={()=>setEdit(null)} refresh={refresh}/>}
    {!!result?.errors.length&&<div role="alert" className={styles.warning}>{result.errors.join(" · ")}</div>}
    <div ref={scroller} className={styles.scroll}>
      <table aria-label={group.schema+"."+group.name}><thead><tr>
        <th className={styles.selectCell}><input type="checkbox" aria-label="Select all rows on this page" disabled={!count||!selectable}
          ref={el=>{if(el)el.indeterminate=selected.length>0&&selected.length<count}}
          checked={count>0&&selected.length===count} onChange={e=>select(e.target.checked?rows.map((_,i)=>i):[])}/></th>
        <th>Database</th>{order.map(({c})=><th key={c.name} className={frozen===c.name?styles.frozen:undefined}>
          <ColumnMenu column={c} frozen={frozen===c.name} onFreeze={()=>{freeze(frozen===c.name?null:c.name);scroller.current?.scrollTo({left:0})}}
            canEdit={group.schema==="public"&&!c.primary} onEdit={setEdit}
            sort={sort} onSort={next=>setQuery({filters,page:0,sort:next})}/>
        </th>)}
        <th className={styles.addCell}><button className={styles.plus} title={group.schema==="public"?"Add column":"Only public tables support column changes"} aria-label="Add column" disabled={!result||group.schema!=="public"} onClick={()=>show("add")}>+</button></th>
      </tr></thead><tbody>
        {rows.map(({source,row},i)=><tr key={source.id+":"+i} data-selected={selected.includes(i)}>
          <td className={styles.selectCell}><input type="checkbox" disabled={!selectable} aria-label={"Select row "+(i+1)+" from "+source.name} checked={selected.includes(i)} onChange={e=>select(e.target.checked?[...selected,i]:selected.filter(n=>n!==i))}/></td>
          <td className={styles.source}><DatabaseProviderIcon adapter={source.adapter} size={14}/>{source.name}</td>{order.map(({c,i:j})=><td key={c.name} onDoubleClick={e=>{if(row&&rows[i].token&&!c.primary&&!c.sensitive&&group.schema==="public")setCell({index:i,field:j,rect:e.currentTarget.getBoundingClientRect()})}} className={frozen===c.name?styles.frozen:undefined} title={row[j]??undefined}>{row[j]===null?<em>NULL</em>:row[j]}</td>)}
          <td/>
        </tr>)}
      </tbody></table>
      {!result?<Skeleton rowsOnly/>:!count&&<div className={styles.message}>{result.errors.length?"No rows returned from available sources.":filters.length?"No rows match these filters.":page?"No rows on this page.":"This table is empty."}</div>}
    </div>
    <footer><span>{count} rows shown · {sort?"25 per page":"Up to 25 per database"}</span>
      <button disabled={!page} onClick={()=>change(page-1)}>Previous</button>
      <span>Page {page+1}</span>
      <button disabled={!more||!!result?.errors.length} onClick={()=>change(page+1)}>Next</button>
    </footer>
  </>;
}

function Skeleton({rowsOnly=false}:{rowsOnly?:boolean}) {
  const rows=<div className={styles.bones} role="status" aria-label={rowsOnly?"Loading rows":"Loading tables"}>
    {Array.from({length:16},(_,i)=><div key={i}><i/><i/><i/><i/></div>)}
  </div>;
  return rowsOnly?rows:<div className={styles.layout}><aside className={styles.fakeList}>
    {Array.from({length:12},(_,i)=><i key={i}/>)}</aside>{rows}</div>;
}

function SchemaPicker({schemas,current,groups,onChange}:{schemas:string[];current:string;groups:Group[];onChange:(name:string)=>void}) {
  const ref=useRef<HTMLDetailsElement>(null);
  useEffect(()=>{
    function close(e:PointerEvent){
      if(ref.current&&!ref.current.contains(e.target as Node))ref.current.open=false;
    }
    document.addEventListener("pointerdown",close);
    return ()=>document.removeEventListener("pointerdown",close);
  },[]);
  function dismiss(){
    if(ref.current){ref.current.open=false;ref.current.querySelector("summary")?.focus();}
  }
  const counts=new Map<string,number>();
  for(const group of groups) counts.set(group.schema,(counts.get(group.schema)??0)+1);
  return <details ref={ref} className={styles.picker+" "+styles.schema} onKeyDown={e=>{if(e.key==="Escape")dismiss()}}>
    <summary aria-label={"Schema: "+current}><span>{current}</span><small>{counts.get(current)}</small><CaretDown size={14}/></summary>
    <div className={styles.menu}>
      {schemas.map(name=><button type="button" key={name} aria-pressed={name===current} onClick={()=>{onChange(name);dismiss()}}>
        {name}<small>{counts.get(name)}</small>
      </button>)}
    </div>
  </details>;
}

function Runner({cluster,databases,databasesHref,initial,table}:Omit<Props,"clusterId">&{cluster:string;initial:Source[];table?:Group}) {
  const [customTargets,setTargets]=useState<string[]|null>(null);
  const targets=customTargets??initial.map(db=>db.id);
  const [draft,setDraft]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState<Awaited<ReturnType<typeof collect<Page>>>|null>(null);
  const [history,setHistory]=useState<string[]>([]);
  const request=useRef<AbortController|null>(null);
  useEffect(()=>()=>request.current?.abort(),[]);
  const quote=(s:string)=>'"'+s.replaceAll('"','""')+'"';
  const sample=table?"SELECT * FROM "+quote(table.schema)+"."+quote(table.name)+"\nLIMIT 25;":"";
  const sql=draft??sample;
  const included=(databases??[]).filter(db=>targets.includes(db.id)&&db.adapter!=="mongo");
  function reset(){
    request.current?.abort();
    setBusy(false);
    setResult(null);
  }
  async function run(){
    if(!sql.trim()||!included.length||busy)return;
    const controller=new AbortController();
    request.current=controller;
    setBusy(true);
    setDraft(sql);
    setResult(null);
    setHistory(list=>[sql,...list.filter(item=>item!==sql)].slice(0,10));
    const data=await collect(included,source=>read<Page>(cluster,source.id,{sql},controller.signal),controller.signal);
    if(!controller.signal.aborted){setResult(data);setBusy(false);}
  }
  return <div className={styles.body+" "+styles.sqlBody}>
    <div className={styles.layout}>
      <aside className={styles.history}>
        <button className={base.edit} onClick={()=>{reset();setDraft("")}}>+ New query</button>
        <strong>Recent queries</strong>
        {history.map(q=><button key={q} title={q} onClick={()=>{reset();setDraft(q)}}>{q}</button>)}
        {!history.length&&<small>Queries you run appear here.</small>}
      </aside>
      <div className={styles.content}>
        <header className={styles.runnerBar}>
          <strong>SQL editor</strong>
          <Picker sql databases={databases} databasesHref={databasesHref} selected={targets} setSelected={ids=>{reset();setTargets(ids)}}/>
          <button className={base.primary} disabled={busy||!included.length||!sql.trim()} onClick={run}>{busy?"Running…":"Run query"}</button>
        </header>
        <textarea className={styles.editor} aria-label="SQL query" spellCheck={false} maxLength={16384} value={sql}
          onChange={e=>{reset();setDraft(e.target.value)}} placeholder="SELECT * FROM public.users LIMIT 25;"
          onKeyDown={e=>{if((e.ctrlKey||e.metaKey)&&e.key==="Enter"){e.preventDefault();void run()}}}/>
        <header><strong>Results</strong><span>Read-only SELECT · JOIN, WHERE, ORDER BY, LIMIT · 100 rows by default, 500 maximum per database</span></header>
        <div className={styles.scroll}>
          {busy?<Skeleton rowsOnly/>:!result?<div className={styles.message}>{included.length?"Run a query to see results here.":"Choose databases in the SQL editor to run a query."}</div>:<>
            {result.errors.map((error,i)=><div key={i} role="alert" className={styles.warning}>{error}</div>)}
            {result.items.map(({source,value})=><div key={source.id}>
              <header><DatabaseProviderIcon adapter={source.adapter} size={16}/><strong>{source.name}</strong><span>{value.rows.length} rows</span></header>
              <table aria-label={source.name+" results"}><thead><tr>{value.table.columns.map((column,i)=><th key={i}>{column.name}</th>)}</tr></thead>
                <tbody>{value.rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j} title={cell??undefined}>{cell??<em>NULL</em>}</td>)}</tr>)}</tbody>
              </table>
            </div>)}
          </>}
        </div>
      </div>
    </div>
  </div>;
}
