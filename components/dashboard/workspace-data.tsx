"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";

import Link from "./workspace-link";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowsClockwise, CaretDown, Database, FloppyDisk, Play, MagnifyingGlass, Trash, Plus } from "@phosphor-icons/react";
import PollybaseRecords from "./pollybase-records";
import RecordsDisclosure from "./records-disclosure";
import DatabaseProviderIcon from "./database-provider-icon";
import DatabaseLoadingItem from "./database-loading-item";
import ExplorerMigration from "./explorer-migration";
import {databaseProviderLabels, type RegisteredDatabase } from "@/lib/clusters/database-overview";
import useExplorerSelection from "./use-explorer-selection";
import {resolveExplorerTable} from "@/lib/clusters/explorer-table-selection";
import {readExplorer,collectExplorer as collect} from "@/lib/clusters/explorer-request";
import NavigationIcon from "./navigation-icon";
import motion from "./navigation-motion.module.css";
import CascadeProgress from "./cascade-progress";
import ActionNotice from "./action-notice";
import CreateTableDialog from "./create-table-dialog";
import SchemaDiagram from "./schema-diagram";
import SQLWriteDialog from "./sql-write-dialog";
import SQLScriptDialog from "./sql-script-dialog";
import SQLEditor,{SQLCode} from "./sql-editor";
import {sqlStatements,sqlQueryName,nextQueryName} from "@/lib/clusters/sql-statements";
import actionStyles from "./explorer-actions.module.css";
import InsertMenu from "./explorer-insert";
import {EditColumn,CellEditor,AddColumn,DeleteRows} from "./explorer-actions";
import { mergePage, mergeTableGroups, type Positions, alignRows, groupTables, type Group, type Page, type Source, type Table } from "@/lib/clusters/explorer";
import {ColumnDialog,ColumnMenu,FilterBar,type Edit} from "./explorer-controls";
import {matchesDatabase,type RowFilter,type RowSort} from "@/lib/clusters/explorer-filters";
import WorkspaceTabs from "./workspace-tabs";
import base from "./workspace-policies.module.css";
import styles from "./workspace-data.module.css";

type Props = { clusterId: string; databases: RegisteredDatabase[] | null; databasesHref: string };

function StatementPicker({statements,choose,close}:{statements:string[];choose:(sql:string)=>void;close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  const title=useId();
  useEffect(()=>{ref.current?.showModal()},[]);
  return <dialog ref={ref} className={actionStyles.popup} aria-labelledby={title} onCancel={e=>{e.preventDefault();close()}}>
    <header><h2 id={title}>Choose a statement</h2><button type="button" aria-label="Close" onClick={close}>×</button></header>
    <div className={styles.statementList}>
      <p>Your editor contains {statements.length} statements. Choose one to run, or select one database to run the entire script.</p>
      {statements.map((sql,i)=><button type="button" key={i} onClick={()=>choose(sql)}><strong>Statement {i+1} · {sql.match(/^\w+/)?.[0].toUpperCase()??"SQL"}</strong><code><SQLCode sql={sql}/></code></button>)}
    </div>
    <footer><button className={base.edit} onClick={close}>Cancel</button></footer>
  </dialog>;
}

function DeleteQueryDialog({busy,close,remove}:{busy:boolean;close:()=>void;remove:()=>void}){
  const ref=useRef<HTMLDialogElement>(null),title=useId();
  useEffect(()=>{ref.current?.showModal()},[]);
  return <dialog ref={ref} className={actionStyles.popup} aria-labelledby={title} onCancel={e=>{e.preventDefault();if(!busy)close()}}><header><h2 id={title}>Delete query?</h2><button disabled={busy} aria-label="Close" onClick={close}>×</button></header><div className={actionStyles.fields}><p>This removes the saved query and its draft. Your database records are unchanged.</p></div><footer><button disabled={busy} className={base.edit} onClick={close}>Cancel</button><button disabled={busy} className={actionStyles.danger} onClick={remove}>{busy?'Deleting…':'Delete query'}</button></footer></dialog>;
}

async function read<T>(cluster: string, id: string, body: object, signal: AbortSignal): Promise<T> {
  return readExplorer<T>(cluster,id,body,signal);
}


function Picker({databases, databasesHref, selected, setSelected, pending=false, sql=false}:Omit<Props,"clusterId">&{selected:string[];setSelected:(ids:string[])=>void;pending?:boolean;sql?:boolean}) {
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
          <summary aria-busy={pending||databases===null} aria-label={sql?"SQL targets":"Explorer databases"}>{pending||databases===null?<span className={styles.pickerLoading} role="status" aria-label="Loading selected databases"><i/><i/></span>:<>{active.length>0&&active.every(db=>db.adapter===active[0].adapter)?<DatabaseProviderIcon adapter={active[0].adapter} size={16}/>:<Database size={16}/>}<span>{active.length===1?active[0].name:active.length?active.length+" databases":"Select databases"}</span></>}<CaretDown size={14}/></summary>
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
  const [selected, setSelected, selectionReady] = useExplorerSelection("pollybase:explorer:"+clusterId);
  const [revision, refresh] = useState(0);
  const [rowRevision, refreshRows] = useState(0);
  const [notice,setNotice]=useState({message:"",sequence:0});
  const notify=(message:string)=>setNotice(previous=>({message,sequence:previous.sequence+1}));
  const active = (databases ?? []).filter(db => selected.includes(db.id) && db.adapter !== "mongo");
  const selection = JSON.stringify(active.map(({id,name,adapter}) => ({id,name,adapter})).sort((a,b)=>a.id.localeCompare(b.id)));

  return <div className={base.policies+" "+styles.workspace}>
    <ActionNotice tone="success" title="Success" message={notice.message} sequence={notice.sequence}/>
    <CascadeProgress cluster={clusterId} onComplete={()=>refreshRows(n=>n+1)}/>
    <header className={base.header}>
      <div><h1>Data Workspace</h1><p>Browse rows across databases and compare table structures.</p></div>
      <div className={styles.tools}>
        <Picker pending={!selectionReady} databases={databases} databasesHref={databasesHref} selected={selected} setSelected={setSelected}/>
        <button className={base.edit} disabled={!active.length} aria-label="Refresh Explorer" title="Refresh Explorer" onClick={()=>refresh(n=>n+1)}><ArrowsClockwise size={16}/></button>
      </div>
    </header>
    <Explorer setSelected={setSelected} rowRevision={rowRevision} notify={notify} refresh={()=>refresh(n=>n+1)} databases={databases} databasesHref={databasesHref} revision={revision} selection={selection} cluster={clusterId} empty={
      !databases?<Skeleton/>:!databases.length?<Link className={base.primary} href={databasesHref}>Connect database</Link>:"Select one or more databases to browse their tables."
    }/>
  </div>;
}

function Explorer({notify,refresh,revision,rowRevision,selection,setSelected,cluster,empty,databases,databasesHref}:Omit<Props,"clusterId">&{notify:(message:string)=>void;refresh:()=>void;revision:number;rowRevision:number;selection:string;setSelected:(ids:string[])=>void;cluster:string;empty:React.ReactNode}) {
  const [loaded,setCatalog]=useState<{revision:number;selection:string;groups:Group[];schemas:string[];errors:string[];pending:boolean;completed:string[];loadRevision:number}|null>(null);
  const catalog=loaded?.selection===selection?loaded:null;
  const catalogRefreshing=!!catalog&&catalog.revision!==revision;
  const [filter,setFilter]=useState("");
  const [remembered,remember,tableSelectionReady]=useExplorerSelection('pollybase:explorer:table:'+cluster,[],false);
  function choose(key:string){const group=catalog?.groups.find(g=>g.key===key);if(group)remember([group.schema,group.name,group.key])}
  const [creating,setCreating]=useState(false);
  type PendingTable={id:string;name:string;schema:string;sources:Source[];selection:string;revision:number;error?:string};
  const [pendingTables,setPendingTables]=useState<PendingTable[]>([]);
  const tableRequests=useRef(new Map<string,AbortController>());
  useEffect(()=>{
    const requests=tableRequests.current;
    return()=>{for(const controller of requests.values())controller.abort();requests.clear()};
  },[selection,revision]);
  async function loadNewTable(pending:PendingTable){
    const controller=new AbortController();tableRequests.current.set(pending.id,controller);
    setPendingTables(list=>list.map(item=>item.id===pending.id?{...item,error:undefined}:item));
    try{
      const {items,errors}=await collect(pending.sources,source=>read<Page>(cluster,source.id,{schema:pending.schema,table:pending.name},controller.signal),controller.signal);
      if(controller.signal.aborted)return;
      if(errors.length)throw Error(errors.join(' · '));
      const added=groupTables(items.map(({source,value})=>({source,tables:[value.table]})));
      setCatalog(previous=>previous?.selection===pending.selection&&previous.revision===pending.revision?{...previous,groups:mergeTableGroups(previous.groups,added)}:previous);
      setPendingTables(list=>list.filter(item=>item.id!==pending.id));
    }catch(error){if(!controller.signal.aborted)setPendingTables(list=>list.map(item=>item.id===pending.id?{...item,error:(error as Error).message}:item))}
    finally{if(tableRequests.current.get(pending.id)===controller)tableRequests.current.delete(pending.id)}
  }
  function createdTable(message:string,name:string,members:string[]){
    setCreating(false);notify(message);
    if(table)choose(table.key);
    const pending:PendingTable={id:crypto.randomUUID(),name,schema:'public',sources:(JSON.parse(selection) as Source[]).filter(source=>members.includes(source.id)),selection,revision};
    if(!pending.sources.length)return;
    setPendingTables(list=>[...list.filter(item=>item.selection===selection&&item.revision===revision),pending]);
    void loadNewTable(pending);
  }
  useEffect(()=>{
    const controller=new AbortController();
    const sources: Source[]=JSON.parse(selection);
    const publish=({items,errors,pending,completed}:Awaited<ReturnType<typeof collect<{tables:Table[];schemas:string[]}>>>)=>{
      if(!controller.signal.aborted) setCatalog(previous=>{
        if(pending&&previous?.selection===selection&&previous.revision!==revision)return {...previous,pending,completed,loadRevision:revision};
        const groups=groupTables(items.map(({source,value})=>({source,tables:value.tables}))).map(group=>{
          const prior=previous?.selection===selection?previous.groups.find(item=>item.key===group.key):undefined;
          return prior&&JSON.stringify(prior)===JSON.stringify(group)?prior:group;
        });
        return {revision,selection,groups,schemas:[...new Set(items.flatMap(({value})=>value.schemas))],errors,pending,completed,loadRevision:revision};
      });
    };
    void collect(sources, db=>read<{tables:Table[];schemas:string[]}>(cluster,db.id,{catalog:true},controller.signal),controller.signal,data=>{if(data.pending)publish(data)}).then(publish);

    return ()=>controller.abort();
  },[cluster,selection,revision]);

  const groups=catalog?.groups??[];
  const catalogSources:Source[]=JSON.parse(selection);
  const completed=new Set(catalog?.revision===revision&&!catalog.pending
    ?catalogSources.map(source=>source.id)
    :catalog?.loadRevision===revision?catalog.completed:[]);
  const waiting=catalogSources.filter(source=>!completed.has(source.id));
  const pending=pendingTables.filter(item=>item.selection===selection&&item.revision===revision);
  const schemas=[...new Set([...(catalog?.schemas??[]),...groups.map(t=>t.schema),...pending.map(t=>t.schema)])].sort((a,b)=>a==='public'?-1:b==='public'?1:a.localeCompare(b));
  const table=tableSelectionReady?resolveExplorerTable(groups,remembered,!!catalog&&!catalog.pending&&!catalog.errors.length,schemas):undefined;
  const current=table?.schema??(schemas.includes(remembered[0])?remembered[0]:schemas.includes("public")?"public":schemas[0]);
  const rememberedValue=JSON.stringify(remembered);
  useEffect(()=>{if(!tableSelectionReady||!catalog||catalog.pending||catalog.errors.length||selection==='[]')return;
    const next=table?[table.schema,table.name,table.key]:current?[current,'','']:[];
    if(JSON.stringify(next)!==rememberedValue)remember(next);
  },[tableSelectionReady,catalog,table,current,remember,rememberedValue,selection]);
  const visible=groups.filter(t=>t.schema===current && (t.schema+"."+t.name+" "+t.sources.map(s=>s.name).join(" ")).toLowerCase().includes(filter.trim().toLowerCase()));
  const entries=[...visible.map(table=>({name:table.name,table,pending:undefined as PendingTable|undefined})),...pending.filter(item=>item.schema===current&&item.name.toLowerCase().includes(filter.trim().toLowerCase())).map(item=>({name:item.name,table:undefined as Group|undefined,pending:item}))].sort((a,b)=>a.name.localeCompare(b.name));

  const [browseTables, setBrowseTables] = useState(false);
  const tableToggle = useRef<HTMLButtonElement>(null);
  const placeholder=remembered[1]&&catalog?.errors.length&&!table?"Could not verify the selected table. Retry loading tables.":selection==="[]"?empty:catalog?.errors.length&&!groups.length?"Could not load tables from the selected databases.":current&&!groups.some(group=>group.schema===current)?`No readable tables in ${current} yet. Create a table or check this connection’s permissions.`:!groups.length?"No readable tables found.":"No matching tables.";
  const panel=(view:string)=> <div className={styles.body}>
    <ExplorerMigration key={cluster} cluster={cluster} sources={catalogSources} databases={databases??[]}
      revision={revision} refresh={refresh} openTable={(ids,schema,name)=>{
        setFilter("");
        setSelected(ids);
        remember([schema,name,""]);
        refresh();
      }}/>
    {!!catalog?.errors.length&&<div role="alert" className={styles.warning}>{catalog.errors.join(" · ")}</div>}
    {schemas.length>0||groups.length>0||pending.length>0||waiting.length>0?<div className={styles.layout}>
      <aside className={styles.browser} data-compact={!!table && !browseTables && !pending.length}>
        <div className={styles.schemaTools}>
          {table && !pending.length && <button type="button" ref={tableToggle} className={styles.tableToggle}
            aria-expanded={browseTables} aria-label={`Browse tables, selected ${table.schema}.${table.name}`}
            onClick={() => setBrowseTables(open => !open)}>
            <NavigationIcon name="data" size={17}/>
            <span>{table.schema}.{table.name}</span><CaretDown size={15}/>
          </button>}
          {schemas.length?<SchemaPicker schemas={schemas} current={current} groups={groups} onChange={name=>{remember([name,"",""]);setFilter("")}}/>:<div className={styles.schemaPending} aria-hidden="true"/>}<button type="button" className={styles.newTableButton+" "+motion.trigger} aria-label="New table" title="New table" onClick={()=>setCreating(true)}><span className={styles.newTableGlyph}><NavigationIcon name="data" size={18}/><Plus size={10}/></span></button></div>
        <label><MagnifyingGlass size={15}/><input type="search" aria-label="Filter tables" placeholder="Filter tables…" value={filter} onChange={e=>setFilter(e.target.value)}/></label>
        <div className={styles.entries}>
          {entries.map(entry=>entry.table?<button className={motion.trigger+" "+styles.loadedEntry} key={entry.table.key} aria-pressed={entry.table===table} onClick={()=>{
              choose(entry.table!.key);
              if (tableToggle.current?.offsetWidth) {
                setBrowseTables(false);
                tableToggle.current.focus({preventScroll:true});
              }
            }}>
            <NavigationIcon name="data" size={16}/><span>{entry.table.name}<small>{entry.table.sources.map(s=>s.name).join(", ")}</small></span>
          </button>:entry.pending?.error?<div key={entry.pending.id} className={styles.tableLoadError} role="alert"><span>{entry.name}<small>{entry.pending.error}</small></span><button type="button" onClick={()=>void loadNewTable(entry.pending!)}>Retry</button></div>:<div key={entry.pending!.id} className={styles.tablePending} role="status" aria-label={'Loading table '+entry.name}><i/><span><i/><i/></span></div>)}
          {waiting.length>0&&<span role="status" className={styles.rowStatus}>Loading {waiting.length} databases</span>}
          {catalogSources.map(source=><DatabaseLoadingItem key={revision+":"+source.id} loading={!completed.has(source.id)}/>)}
        </div>
      </aside>
      {table?<div className={styles.content}>
        {view==="schema"&&<header><strong>{table.schema}.{table.name}</strong><span>{table.columns.length} columns · {table.sources.map(s=>s.name).join(", ")}</span></header>}
        {view==="explorer"?<Rows revision={revision+rowRevision} catalogRefreshing={catalogRefreshing} notify={notify} databases={databases??[]} selection={selection} catalog={groups} refresh={refresh} key={table.key} group={table} cluster={cluster}/>:
          <div className={styles.scroll}><table><thead><tr><th>Column</th><th>Type</th><th>Primary key in all sources</th></tr></thead><tbody>
            {table.columns.map(c=><tr key={c.name}><td>{c.name}</td><td>{c.type}</td><td>{c.primary?"Yes":"—"}</td></tr>)}
          </tbody></table></div>}
      </div>:selection!=="[]"&&(!catalog||catalog.pending)?<Skeleton rowsOnly/>:<div className={styles.message}>{placeholder}</div>}
    </div>:selection!=="[]"&&!catalog?<Skeleton/>:<div className={styles.message}><span>{placeholder}</span>{selection!=="[]"&&databases?.some(db=>db.adapter!=="mongo")&&<button type="button" className={base.edit} onClick={()=>setCreating(true)}><NavigationIcon name="data" size={16}/>New table</button>}{!!catalog?.errors.length&&<button type="button" className={base.edit} onClick={refresh}>Retry loading tables</button>}</div>}
  </div>;
  return <>{creating&&<CreateTableDialog cluster={cluster} selected={JSON.parse(selection)} databases={databases??[]} close={()=>setCreating(false)} done={createdTable}/>}<WorkspaceTabs dock urlKey="option" label="Data workspace tools" items={["Explorer","SQL","Schema"].map(label=>({
    id:label.toLowerCase(),label,className:styles.panel,content:label==="Schema"?<div className={styles.body}><SchemaDiagram groups={groups} cluster={cluster} selection={selection} loading={!catalog&&selection!=="[]"}/></div>:label==="SQL"?<Runner refresh={refresh} notify={notify} cluster={cluster} databases={databases} databasesHref={databasesHref} table={table} initial={JSON.parse(selection)}/>:panel(label.toLowerCase())
  }))}/></>;
}

function Rows({notify,group,cluster,refresh,catalog,databases,selection,revision,catalogRefreshing}:{notify:(message:string)=>void;databases:RegisteredDatabase[];selection:string;catalog:Group[];group:Group;cluster:string;refresh:()=>void;revision:number;catalogRefreshing:boolean;}) {
  const native=group.schema==="public"&&group.name==="records"&&group.sources.every(s=>s.adapter==="pollybase");
  const keyColumn=group.columns.findIndex(c=>c.name==="key");
  const [copyError,setCopyError]=useState(false);
  const [live,setLive]=useState({busy:false,error:""});
  const [query,updateQuery]=useState<{page:number;filters:RowFilter[];sort:RowSort|null}>({page:0,filters:[],sort:native&&group.columns.some(c=>c.name==="updated_at")?{column:"updated_at",desc:true}:null});
  const {page,filters,sort}=query;
  const [frozen,freeze]=useState<string|null>(null);
  const [edit,setEdit]=useState<Edit|null>(null);
  const [history,setHistory]=useState<Positions[]>([{}]);
  const [selected,select]=useState<string[]>([]);
  const [popup,show]=useState<"add"|"delete"|null>(null);
  const [cell,setCell]=useState<{index:number;field:number;rect:DOMRect}|null>(null);
  function setQuery(next:typeof query){
    select([]);setHistory([{}]);updateQuery(next);
  }
  const positions=history[page];
  const [loaded,setLoaded]=useState<{query:typeof query;group:Group;revision:number;data:Awaited<ReturnType<typeof collect<Page>>>}|null>(null);
  const result=!catalogRefreshing&&loaded?.query===query&&loaded.group===group&&loaded.revision===revision?loaded.data:null;
  const order=group.columns.map((c,i)=>({c,i})).sort((a,b)=>Number(b.c.name===frozen)-Number(a.c.name===frozen));
  const scroller=useRef<HTMLDivElement>(null);
  // A modal must keep the exact row and edit token that the user opened.
  const editing=!!cell||!!popup||!!edit;
  const paused=useRef(false);
  const resume=useRef<(()=>void)|null>(null);
  useLayoutEffect(()=>{
    paused.current=editing;
    if(!editing)resume.current?.();
  },[editing]);
  useEffect(()=>{
    if(catalogRefreshing)return;
    const controller=new AbortController();
    const signal=controller.signal;
    const sources=group.sources.filter(db=>filters.filter(f=>f.column==="@database").every(f=>matchesDatabase(db.name,f)));
    const panel=scroller.current?.closest<HTMLElement>('[role="tabpanel"]');
    const visible=()=>!document.hidden&&!panel?.hidden;
    const dirty=new Set<string>();
    let stream:EventSource|undefined;
    let retry:ReturnType<typeof setTimeout>|undefined;
    let scheduled:ReturnType<typeof setTimeout>|undefined;
    let fallback:ReturnType<typeof setTimeout>|undefined;
    let versions:string[]=[];
    let running=false,started=false,failures=0,lastRead=0;
    let data:Awaited<ReturnType<typeof collect<Page>>>|undefined;
    async function readSource(db:Source){
      const pageData=await read<Page>(cluster,db.id,{schema:group.schema,table:group.name,page,filters:filters.filter(f=>f.column!=="@database"),sort,offset:positions[db.id]??0},signal);
      return {...pageData,rows:alignRows(group,pageData)};
    }
    function schedule(){
      if(!dirty.size||scheduled||running||paused.current||!visible()||signal.aborted)return;
      scheduled=setTimeout(()=>{scheduled=undefined;void update()},Math.max(180,1000-(Date.now()-lastRead)));
    }
    async function update(){
      if(!data||running||paused.current||!visible()||signal.aborted)return;
      const changed=sources.filter(source=>dirty.has(source.id));
      dirty.clear();
      running=true;
      lastRead=Date.now();
      setLive({busy:true,error:""});
      const delta=await collect(data.errors.length?sources:changed,readSource,signal);
      if(signal.aborted)return;
      running=false;
      if(paused.current||!visible()){
        changed.forEach(source=>dirty.add(source.id));
      }else if(!delta.errors.length){
        const items=new Map([...data.items,...delta.items].map(item=>[item.source.id,item]));
        data={...delta,items:sources.flatMap(source=>items.get(source.id)??[])};
        const keys=new Set(mergePage(data.items,group,sort,positions).rows.map(({source,row,token})=>JSON.stringify([source.id,native?row[keyColumn]:token])));
        select(old=>old.filter(key=>keys.has(key)));
        setLoaded({query,group,revision,data});
      }
      setLive({busy:false,error:delta.errors.join(" · ")});
      schedule();
    }
    async function initial(){
      if(started||signal.aborted||!visible())return;
      started=true;
      running=true;
      setLive({busy:false,error:""});
      function publish(snapshot:Awaited<ReturnType<typeof collect<Page>>>){
        if(signal.aborted)return;
        select([]);
        setLoaded({query,group,revision,data:snapshot});
      }
      data=await collect(sources,readSource,signal,publish);
      if(!sources.length)publish(data);
      running=false;
      schedule();
    }
    function disconnect(){
      stream?.close();
      stream=undefined;
      clearTimeout(retry);
      clearTimeout(fallback);
    }
    function watch(){
      if(!visible()||signal.aborted){disconnect();return}
      schedule();
      if(stream)return;
      if(!sources.length||typeof EventSource==="undefined"){void initial();return}
      const params=new URLSearchParams({schema:group.schema,table:group.name});
      sources.slice(1).forEach(source=>params.append("source",source.id));
      const events=new EventSource("/api/clusters/"+cluster+"/databases/"+sources[0].id+"/changes?"+params);
      stream=events;
      // Subscribe before reading to close the snapshot race. Never block initial
      // browsing on a slow or unavailable stream.
      fallback=setTimeout(()=>void initial(),1500);
      events.onmessage=event=>{
        if(stream!==events)return;
        clearTimeout(fallback);
        if(failures>=2)setLive({busy:false,error:""});
        failures=0;
        const next=event.data.split(",");
        if(started)sources.forEach((source,i)=>{if(versions[i]!==next[i])dirty.add(source.id)});
        versions=next;
        void initial();
        schedule();
      };
      events.onerror=()=>{
        if(stream!==events)return;
        disconnect();
        void initial();
        if(++failures>=2)setLive({busy:false,error:"Live connection unavailable. Reconnecting."});
        retry=setTimeout(watch,Math.min(30000,1000*2**(failures-1)));
      };
    }
    resume.current=schedule;
    const observer=new MutationObserver(watch);
    if(panel)observer.observe(panel,{attributes:true,attributeFilter:["hidden"]});
    document.addEventListener("visibilitychange",watch);
    window.addEventListener("online",watch);
    watch();
    return ()=>{
      controller.abort();disconnect();observer.disconnect();clearTimeout(scheduled);
      resume.current=null;
      document.removeEventListener("visibilitychange",watch);
      window.removeEventListener("online",watch);
    };
  },[cluster,group,page,filters,sort,query,positions,revision,catalogRefreshing,native,keyColumn]);
  useEffect(()=>{scroller.current?.scrollTo(0,0)},[query]);
  const {rows,next,more}=mergePage((result??loaded?.data)?.items??[],group,sort,positions);
  const count=rows.length;
  const managed=(result??loaded?.data)?.items.some(item=>item.value.managed);
  const builtIn=group.schema==="public"&&group.name==="records"&&group.sources.some(source=>source.adapter==="pollybase");
  const [recordsOpen,setRecordsOpen]=useState(false);
  const [recordsVisited,setRecordsVisited]=useState(false);
  const recordsId=useId();
  const nativeSources=group.sources.filter(source=>source.adapter==="pollybase");
  const selectable=!!result&&!result.pending&&group.schema==="public"&&(native?keyColumn>=0:rows.every(r=>r.token));
  const ids=rows.map(({source,row,token})=>JSON.stringify([source.id,native?row[keyColumn]:token]));
  const chosen=rows.filter((_,i)=>selected.includes(ids[i]));
  const refreshing=!result||result.pending||live.busy;
  async function copyRecords(){
    setCopyError(false);
    const records=chosen.map(({source,row})=>({
      database:source.name,...Object.fromEntries(group.columns.map((c,i)=>[c.name,row[i]]))
    }));
    try{
      await navigator.clipboard.writeText(JSON.stringify(records,null,2));
      notify("Selected records copied.");
    }catch{setCopyError(true)}
  }
  function change(target:number){
    select([]);
    if(target>page)setHistory([...history.slice(0,page+1),next]);
    updateQuery({...query,page:target});
  }
  return <>
    <div className={styles.rowToolbar}>
    <FilterBar group={group} filters={filters} loading={refreshing} apply={next=>setQuery({page:0,filters:next,sort})}/>
    {native&&chosen.length>0&&<button type="button" disabled={!selectable} className={base.edit} onClick={copyRecords}>Copy selected ({chosen.length})</button>}
    {builtIn?<button type="button" className={base.edit} aria-expanded={recordsOpen} aria-controls={recordsId} onClick={()=>{setRecordsVisited(true);setRecordsOpen(open=>!open)}}>{recordsOpen?"Close records":"Manage records"}</button>:<InsertMenu selectedCount={selected.length} onDelete={()=>show("delete")} databases={databases} selection={selection} managed={!!managed} group={group} cluster={cluster} addColumn={()=>show("add")} done={message=>{notify(message);setQuery({...query,page:0})}}/>}
    </div>
    <RecordsDisclosure id={recordsId} open={recordsOpen}>{recordsVisited&&nativeSources.map(source=><PollybaseRecords key={source.id} clusterId={cluster} databaseId={source.id} name={source.name} onChange={async()=>{setQuery({...query,page:0})}}/>)}</RecordsDisclosure>
    {popup==="delete"&&<DeleteRows rows={chosen} group={group} cluster={cluster} close={()=>show(null)} done={message=>{
      show(null);notify(message);setQuery({...query,page:0});
    }}/>}
    {popup==="add"&&<AddColumn databases={databases} selection={selection} managed={!!managed} catalog={catalog} group={group} cluster={cluster} close={()=>show(null)} done={message=>{show(null);notify(message);refresh()}}/>}
    {cell&&<CellEditor group={group} cluster={cluster} record={rows[cell.index]} field={cell.field} rect={cell.rect}
      close={()=>setCell(null)} done={message=>{setCell(null);notify(message);select([]);updateQuery({...query})}}/>}
    {edit?.action==="rename"?<EditColumn column={edit.column} databases={databases} selection={selection} managed={!!managed} catalog={catalog} group={group} cluster={cluster} close={()=>setEdit(null)} done={message=>{setEdit(null);notify(message);refresh()}}/>:edit&&<ColumnDialog databases={databases} selection={selection} edit={edit} group={group} cluster={cluster} close={()=>setEdit(null)} refresh={()=>{notify("Column updated.");refresh()}}/>}
    {copyError&&chosen.length>0&&<div role="alert" className={styles.warning}>Clipboard unavailable. Check clipboard permissions.</div>}
    {result&&live.error&&<div role="alert" className={styles.warning}>{live.error} <button type="button" onClick={()=>updateQuery({...query})}>Refresh</button></div>}
    {!!result?.errors.length&&<div role="alert" className={styles.warning}>{result.errors.join(" · ")}</div>}
    <div ref={scroller} className={styles.scroll}>
      <table aria-busy={refreshing} aria-label={group.schema+"."+group.name}><thead><tr>
        <th className={styles.selectCell}><input type="checkbox" aria-label="Select all rows on this page" disabled={!count||!selectable}
          ref={el=>{if(el)el.indeterminate=chosen.length>0&&chosen.length<count}}
          checked={count>0&&chosen.length===count} onChange={e=>select(e.target.checked?ids:[])}/></th>
        <th>Database</th>{order.map(({c})=><th key={c.name} className={frozen===c.name?styles.frozen:undefined}>
          <ColumnMenu column={c} frozen={frozen===c.name} onFreeze={()=>{freeze(frozen===c.name?null:c.name);scroller.current?.scrollTo({left:0})}}
            canEdit={!builtIn&&group.schema==="public"&&!c.primary} onEdit={setEdit}
            sort={sort} onSort={next=>setQuery({filters,page:0,sort:next})}/>
        </th>)}
        <th className={styles.addCell}><button className={styles.plus} title={group.schema==="public"?"Add column":"Only public tables support column changes"} aria-label="Add column" disabled={builtIn||!result||group.schema!=="public"} onClick={()=>show("add")}>+</button></th>
      </tr></thead><tbody className={!result?styles.refreshingRows:undefined}>
        {!result&&!rows.length&&Array.from({length:16},(_,i)=><tr key={"loading-"+i} aria-hidden="true">
          <td className={styles.selectCell}/><td>{'\u00a0'}</td>{order.map(({c})=><td key={c.name}>{'\u00a0'}</td>)}<td/>
        </tr>)}
        {rows.map(({source,row},i)=><tr key={native?ids[i]:source.id+":"+i} data-selected={selected.includes(ids[i])}>
          <td className={styles.selectCell}><input type="checkbox" disabled={!selectable} aria-label={"Select row "+(i+1)+" from "+source.name} checked={selected.includes(ids[i])} onChange={e=>select(e.target.checked?[...selected,ids[i]]:selected.filter(n=>n!==ids[i]))}/></td>
          <td className={styles.source}><DatabaseProviderIcon adapter={source.adapter} size={14}/>{source.name}</td>{order.map(({c,i:j})=><td key={c.name} onDoubleClick={e=>{if(row&&rows[i].token&&!c.primary&&!c.sensitive&&group.schema==="public")setCell({index:i,field:j,rect:e.currentTarget.getBoundingClientRect()})}} className={frozen===c.name?styles.frozen:undefined} title={row[j]??undefined}>{row[j]===null?<em>NULL</em>:row[j]}</td>)}
          <td/>
        </tr>)}
      </tbody></table>
      {!result||result.pending?<span role="status" className={styles.rowStatus}>Refreshing rows…</span>:!count&&<div className={styles.message}>{result.errors.length?"No rows returned from available sources.":filters.length?"No rows match these filters.":page?"No rows on this page.":"This table is empty."}</div>}
    </div>
    <footer><span>{count} rows shown · {sort?"25 per page":"Up to 25 per database"}</span>
      <button disabled={!result||result.pending||!page} onClick={()=>change(page-1)}>Previous</button>
      <span>Page {page+1}</span>
      <button disabled={!result||result.pending||!more||!!result?.errors.length} onClick={()=>change(page+1)}>Next</button>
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

function Runner({refresh,notify,cluster,databases,databasesHref,initial,table}:Omit<Props,"clusterId">&{refresh:()=>void;notify:(message:string)=>void;cluster:string;initial:Source[];table?:Group}) {
  const [targets,setTargets,targetsReady]=useExplorerSelection("pollybase:sql-targets:"+cluster,initial.map(db=>db.id));
  type QueryResult=Omit<Awaited<ReturnType<typeof collect<Page>>>,"pending"|"completed"> & {summary?:string};
  const [pendingWrite,setPendingWrite]=useState<{sql:string;sources:Source[]}|null>(null);
  const [statements,chooseStatement]=useState<string[]|null>(null);
  const [script,setScript]=useState<{parts:string[];source:Source}|null>(null);
  const [queries,setQueries]=useState<{id:number;sql:string|null;result?:QueryResult|null;savedId?:string;name?:string;savedSQL?:string}[]>([{id:1,sql:null}]);
  const [activeQuery,setActiveQuery]=useState(1);
  const nextQuery=useRef(2);
  const [saveStatus,setSaveStatus]=useState("");
  const [saving,setSaving]=useState(false);
  const [deleting,setDeleting]=useState<number|null>(null);
  const [loadedQueries,setLoadedQueries]=useState(false);
  useEffect(()=>{
    const ctrl=new AbortController();
    dashboardFetch('/api/clusters/'+cluster+'/queries',{signal:ctrl.signal,cache:'no-store'}).then(async r=>{const data=await r.json();if(!r.ok)throw Error(data.error);return data as {id:string;name:string;sql:string}[]}).then(data=>{
      if(ctrl.signal.aborted)return;
      const saved=data.map(q=>({id:nextQuery.current++,savedId:q.id,name:q.name,sql:q.sql,savedSQL:q.sql}));
      setQueries(list=>list.length===1&&list[0].sql===null&&saved.length?saved:[...list,...saved]);
      if(saved.length)setActiveQuery(saved[0].id);
      setLoadedQueries(true);
    }).catch(e=>{if(!ctrl.signal.aborted){setSaveStatus(e.message||'Could not load saved queries.');setLoadedQueries(true)}});
    return ()=>ctrl.abort();
  },[cluster]);
  const queryId=useId();
  const queryButtons=useRef<(HTMLButtonElement|null)[]>([]);
  const currentQuery=queries.find(q=>q.id===activeQuery)!;
  const draft=currentQuery.sql;
  const result=currentQuery.result??null;
  function setDraft(sql:string){
    const name=sql.trim()?sqlQueryName(sql):undefined;
    setQueries(list=>list.map(q=>q.id===activeQuery?{...q,sql,name}:q));
    setSaveStatus("");
  }
  function setResult(result:QueryResult|null){setQueries(list=>list.map(q=>q.id===activeQuery?{...q,result}:q))}
  const [busy,setBusy]=useState(false);


  const request=useRef<AbortController|null>(null);
  useEffect(()=>()=>request.current?.abort(),[]);
  const quote=(s:string)=>'"'+s.replaceAll('"','""')+'"';
  const sample=table?"SELECT * FROM "+quote(table.schema)+"."+quote(table.name)+"\nLIMIT 25;":"";
  const sql=draft??sample;
  const included=(databases??[]).filter(db=>targets.includes(db.id)&&db.adapter!=="mongo");
  async function saveQuery(){
    if(saving||!loadedQueries||!sql.trim())return;
    const query=currentQuery, text=sql, savedId=query.savedId??crypto.randomUUID();
    setSaving(true);setSaveStatus('Saving…');
    try{const response=await dashboardFetch('/api/clusters/'+cluster+'/queries',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:savedId,name:sqlQueryName(text),sql:text})});const data=await response.json();if(!response.ok)throw Error(data.error);
      setQueries(list=>list.map(q=>q.id===query.id?{...q,sql:q.sql??text,name:q.sql===null?sqlQueryName(text):q.name,savedId,savedSQL:text}:q));setSaveStatus('Saved');
    }catch(e){setSaveStatus((e as Error).message||'Could not save query.')}finally{setSaving(false)}
  }
  async function deleteQuery(){
    const query=queries.find(q=>q.id===deleting);if(!query||saving)return;
    setSaving(true);
    try{if(query.savedId){const response=await dashboardFetch('/api/clusters/'+cluster+'/queries',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:query.savedId})});if(!response.ok){const data=await response.json();throw Error(data.error)}}
      const remaining=queries.filter(q=>q.id!==query.id);
      if(!remaining.length)remaining.push({id:nextQuery.current++,sql:'',name:'Query 1'});
      setQueries(remaining);if(activeQuery===query.id){request.current?.abort();setBusy(false);setActiveQuery(remaining[0].id)}setDeleting(null);setSaveStatus('Query deleted');
    }catch(e){setSaveStatus((e as Error).message)}finally{setSaving(false)}
  }
  function reset(){
    request.current?.abort();
    setBusy(false);
    setResult(null);
  }
  function run(single=false){
    if(!sql.trim()||!included.length||busy)return;
    try{
      const parts=sqlStatements(sql);
      const atomic=parts.some(part=>/^(?:BEGIN|START\s+TRANSACTION|COMMIT|ROLLBACK|SAVEPOINT|RELEASE|END)\b/i.test(part));
      const admin=parts.length===1&&/^(?:GRANT|REVOKE|CREATE\s+(?:UNIQUE\s+)?INDEX)\b/i.test(parts[0]);
      if(atomic||admin){
        if(included.length!==1)throw Error("Choose one database for this transaction.");
        setResult(null);
        setScript({parts:admin?["BEGIN",parts[0],"COMMIT"]:parts,source:included[0]});
        return;
      }
      if(parts.length>1){
        setResult(null);
        if(single||included.length!==1)chooseStatement(parts);
        else setScript({parts,source:included[0]});
        return;
      }
      if(parts.length)void execute(parts[0]);
    }catch(error){setResult({items:[],errors:[(error as Error).message]})}
  }
  async function execute(statement:string){
    if(!included.length||busy)return;
    if(!/^\s*SELECT\b/i.test(statement)){
      request.current?.abort();
      setResult(null);
      setPendingWrite({sql:statement,sources:included.map(({id,name,adapter})=>({id,name,adapter}))});
      return;
    }
    const controller=new AbortController();
    request.current=controller;
    setBusy(true);
    if(draft===null)setDraft(sql);
    setResult(null);

    const data=await collect(included,source=>read<Page>(cluster,source.id,{sql:statement},controller.signal),controller.signal);
    if(!controller.signal.aborted){setResult(data);setBusy(false);}
  }
  let multiple=false;
  try { multiple=sqlStatements(sql).length>1; } catch { /* Run reports incomplete SQL. */ }
  return <div className={styles.body+" "+styles.sqlBody}>
    {script&&<SQLScriptDialog statements={script.parts} source={script.source} refresh={refresh} cluster={cluster} close={()=>setScript(null)} done={summary=>{setScript(null);notify(summary);setResult({items:[],errors:[],summary})}}/>}
    {statements&&<StatementPicker statements={statements} close={()=>chooseStatement(null)} choose={statement=>{chooseStatement(null);void execute(statement)}}/>}
    {deleting!==null&&<DeleteQueryDialog busy={saving} close={()=>setDeleting(null)} remove={()=>void deleteQuery()}/>}
    {pendingWrite&&<SQLWriteDialog refresh={refresh} sql={pendingWrite.sql} selected={pendingWrite.sources} databases={databases??[]} cluster={cluster} close={()=>setPendingWrite(null)} done={summary=>{notify(summary);setResult({items:[],errors:[],summary});setPendingWrite(null)}}/>}
    <div className={styles.layout}>
      <aside className={styles.history}>
        <button className={base.edit} onClick={()=>{
          request.current?.abort();setBusy(false);const id=nextQuery.current++;
          const name=nextQueryName(queries.map((q,i)=>q.name&&/^Query \d+$/.test(q.name)?q.name:"Query "+(i+1)));
          setQueries(list=>[...list,{id,sql:"",name}]);setActiveQuery(id);
        }}>+ New query</button>
        <strong>Queries</strong>
        <div className={styles.queryTabs} role="tablist" aria-label="SQL queries">
          {queries.map((query,index)=><div key={query.id} className={styles.queryEntry}><button type="button" role="tab" key={query.id} ref={node=>{queryButtons.current[index]=node}}
            id={queryId+"-tab-"+query.id} aria-selected={activeQuery===query.id} aria-controls={queryId+"-editor"}
            tabIndex={activeQuery===query.id?0:-1} title={query.sql??sample}
            onClick={()=>{request.current?.abort();setBusy(false);setActiveQuery(query.id)}}
            onKeyDown={e=>{
              let next=index;
              if(e.key==="ArrowDown"||e.key==="ArrowRight")next=(index+1)%queries.length;
              else if(e.key==="ArrowUp"||e.key==="ArrowLeft")next=(index+queries.length-1)%queries.length;
              else if(e.key==="Home")next=0;
              else if(e.key==="End")next=queries.length-1;
              else return;
              e.preventDefault();request.current?.abort();setBusy(false);setActiveQuery(queries[next].id);queryButtons.current[next]?.focus();
            }}>
            <span className={styles.queryGlyph} aria-hidden="true">⌘</span>
            <span><strong>{query.name??"Query "+(index+1)}{query.savedId&&(query.sql??sample)!==query.savedSQL?" •":""}</strong><small>{(query.sql??sample).replace(/\s+/g," ").trim()||"Empty query"}</small></span>
            {(!query.savedId||(query.sql??sample)!==query.savedSQL)&&<i aria-label="Unsaved changes"/>}
          </button><button type="button" className={styles.queryTrash} aria-label={"Delete "+(query.name??"Query "+query.id)} onClick={()=>setDeleting(query.id)}><Trash size={15}/></button></div>)}
        </div>
      </aside>
      <div className={styles.content}>
        <header className={styles.runnerBar}>
          <strong>{currentQuery.name??"Query "+(queries.indexOf(currentQuery)+1)}</strong><span role="status" className={styles.saveStatus}>{saveStatus}</span>
          <button className={base.edit+" "+styles.saveQuery} aria-label={saving?"Saving query":"Save query"} title="Save query" disabled={saving||!loadedQueries||!sql.trim()} onClick={()=>void saveQuery()}>
            <FloppyDisk size={19} aria-hidden="true"/><span>{saving?"Saving…":"Save"}</span>
          </button>
          <Picker pending={!targetsReady} sql databases={databases} databasesHref={databasesHref} selected={targets} setSelected={ids=>{reset();setTargets(ids)}}/>
          <div className={styles.runActions}>
            {multiple&&included.length===1&&<button className={base.edit} disabled={busy} onClick={()=>run(true)}>Run one</button>}
            <button className={base.primary} disabled={busy||!included.length||!sql.trim()} onClick={()=>run()}><Play size={13} weight="fill" aria-hidden="true"/>{busy?"Running…":multiple&&included.length===1?"Run all":"Run query"}</button>
          </div>
        </header>
        <SQLEditor className={styles.editor} aria-label="SQL query" spellCheck={false} maxLength={16384} value={sql}
          onChange={e=>{reset();setDraft(e.target.value)}} placeholder="SELECT * FROM public.users LIMIT 25;"
          onKeyDown={e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="s"){e.preventDefault();void saveQuery();return}if((e.ctrlKey||e.metaKey)&&e.key==="Enter"){e.preventDefault();void run()}}}/>
        <header><strong>Results</strong><span className={styles.resultHint}>SELECT returns 100 rows by default, up to 500 · Use BEGIN and COMMIT for atomic changes on one database</span></header>
        <div className={styles.scroll}>
          {busy?<Skeleton rowsOnly/>:!result?<div className={styles.message}>{included.length?"Run a query to see results here.":"Choose databases in the SQL editor to run a query."}</div>:<>
            {result.summary&&<div className={styles.message} role="status">{result.summary}</div>}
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
