"use client";
import {memo,useCallback,useEffect,useId,useMemo,useRef,useState} from "react";
import type {Group,Source} from "@/lib/clusters/explorer";
import {readExplorer} from "@/lib/clusters/explorer-request";
import {findLineCrossings} from "@/lib/clusters/diagram-line-jumps";
import useCanvasWheel,{zoomCanvas} from "./use-canvas-wheel";
import RoundedSelect from "./rounded-select";
import styles from "./schema-diagram.module.css";
import {extendSchemaLayout as extendLayout,schemaLayoutId as layoutId,schemaLayoutIdentity,type SchemaLayout as Layout} from "@/lib/clusters/schema-layout";
type Relation={name:string;schema:string;table:string;columns:string[];targetSchema:string;targetTable:string;targetColumns:string[];required:boolean;unique:boolean;source:string};
type Point={x:number;y:number};
type Camera={x:number;y:number;scale:number};
type TableRect=Point&{key:string;width:number;height:number};
type LineJump={line:number;cut:string;arc:string};
const compactWidth=(table:Group)=>Math.min(290,Math.max(170,32+table.name.length*7.5,...table.columns.map(c=>66+c.name.length*6.5)));
const SchemaCard=memo(function SchemaCard({table,x,y,width,showDatabases,showTypes}:{table:Group;x:number;y:number;width:number;showDatabases:boolean;showTypes:boolean}){
 return <article data-table={table.key} className={styles.card} style={{transform:`translate3d(${x}px,${y}px,0)`,width}}><header style={{height:showDatabases?51:35}}><strong title={table.schema+"."+table.name}>{table.name}</strong>{showDatabases&&<small>{table.sources.map(s=>s.name).join(', ')}</small>}</header>{table.columns.map(c=><div key={c.name}><b>{[c.primary?'PK':'',c.foreign?'FK':''].filter(Boolean).join(' ')}</b><span>{c.name}</span>{showTypes&&<small title={c.type}>{c.type}</small>}</div>)}</article>;
});

function SchemaMinimap({rectangles,paths,camera,size,setCamera}:{rectangles:TableRect[];paths:string[];camera:Camera;size:{width:number;height:number};setCamera:(next:Camera|((previous:Camera)=>Camera))=>void}){
 const gesture=useRef<((x:number,y:number)=>void)|null>(null);
 const visible={x:-camera.x/camera.scale,y:-camera.y/camera.scale,width:size.width/camera.scale,height:size.height/camera.scale};
 const left=Math.min(visible.x,...rectangles.map(r=>r.x))-40,top=Math.min(visible.y,...rectangles.map(r=>r.y))-40;
 const right=Math.max(visible.x+visible.width,...rectangles.map(r=>r.x+r.width))+40,bottom=Math.max(visible.y+visible.height,...rectangles.map(r=>r.y+r.height))+40;
 const scale=Math.min(204/(right-left),124/(bottom-top)),ox=(220-(right-left)*scale)/2,oy=(140-(bottom-top)*scale)/2;
 return <svg className={styles.minimap} viewBox="0 0 220 140" role="group" tabIndex={0} aria-label="Schema minimap. Click or drag to navigate. Use arrow keys to pan."
  onPointerDown={event=>{
   if(event.button!==0)return;event.preventDefault();event.currentTarget.focus();event.currentTarget.setPointerCapture(event.pointerId);
   const box=event.currentTarget.getBoundingClientRect();
   const move=(x:number,y:number)=>{const worldX=left+((x-box.left)*220/box.width-ox)/scale,worldY=top+((y-box.top)*140/box.height-oy)/scale;setCamera(previous=>({...previous,x:size.width/2-worldX*previous.scale,y:size.height/2-worldY*previous.scale}))};
   gesture.current=move;move(event.clientX,event.clientY);
  }} onPointerMove={event=>gesture.current?.(event.clientX,event.clientY)} onPointerUp={()=>{gesture.current=null}} onPointerCancel={()=>{gesture.current=null}}
  onKeyDown={event=>{const step=event.shiftKey?240:80;if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();setCamera(previous=>({...previous,x:previous.x+(event.key==='ArrowLeft'?step:event.key==='ArrowRight'?-step:0),y:previous.y+(event.key==='ArrowUp'?step:event.key==='ArrowDown'?-step:0)}))}}>
  <title>Schema minimap</title>
  <g transform={`translate(${ox} ${oy}) scale(${scale}) translate(${-left} ${-top})`}>
   {paths.map((d,i)=><path key={i} d={d} className={styles.miniWire} strokeWidth={1/scale}/>)}
   {rectangles.map(rectangle=><rect key={rectangle.key} data-minimap-table={rectangle.key} x={rectangle.x} y={rectangle.y} width={rectangle.width} height={rectangle.height} rx={4/scale} className={styles.miniTable} strokeWidth={1/scale}/>)}
   <rect data-minimap-viewport="true" x={visible.x} y={visible.y} width={visible.width} height={visible.height} className={styles.miniViewport} strokeWidth={1.5/scale}/>
  </g>
 </svg>;
}

function relationshipPath(p:Point,q:Point,aw:number,bw:number,y:number,ty:number,self:boolean){
 if(self){const x=p.x+aw,tx=p.x+aw/2;return {x,y,tx,ty:p.y,d:`M${x} ${y} H${x+36} C${x+80} ${y},${x+80} ${p.y-40},${tx} ${p.y-40} V${p.y}`}}
 const forward=q.x>=p.x+aw+72,backward=p.x>=q.x+bw+72;
 if(forward||backward){
  const direction=forward?1:-1,x=forward?p.x+aw:p.x,tx=forward?q.x:q.x+bw;
  const start=x+direction*36,end=tx-direction*36,bend=Math.max(0,direction*(end-start)/2);
  return {x,y,tx,ty,d:`M${x} ${y} H${start} C${start+direction*bend} ${y},${end-direction*bend} ${ty},${end} ${ty} H${tx}`};
 }
 const x=p.x+aw,tx=q.x+bw,lane=Math.max(x,tx)+64,direction=ty>=y?1:-1,radius=Math.min(12,Math.abs(ty-y)/2);
 return {x,y,tx,ty,d:`M${x} ${y} H${lane-radius} Q${lane} ${y} ${lane} ${y+direction*radius} V${ty-direction*radius} Q${lane} ${ty} ${lane-radius} ${ty} H${tx}`};
}

export default function SchemaDiagram({groups,cluster,selection,loading}:{groups:Group[];cluster:string;selection:string;loading:boolean}){
 const [schema,setSchema]=useState("public"),[notation,setNotation]=useState("crow");
 const [camera,setCamera]=useState<Camera>({x:36,y:36,scale:1});
 const [interacting,setInteracting]=useState(false);
 const motionFrame=useRef<number|null>(null),pendingMotion=useRef<(()=>void)|null>(null);
 const [showDatabases,setShowDatabases]=useState(true),[showTypes,setShowTypes]=useState(true);
 const [view,setView]=useState<'schema'|'diagram'>('diagram');
 const [jumpState,setJumpState]=useState<{geometry:string;items:LineJump[]}>({geometry:'',items:[]});
 const columnStart=showDatabases?64:48;
 const [cardWidths,setCardWidths]=useState<Record<string,number>>({});
 const targetWidth=useCallback((table:Group)=>showTypes?290:compactWidth(table),[showTypes]);
 const cardWidth=useCallback((table:Group)=>cardWidths[table.key]??targetWidth(table),[cardWidths,targetWidth]);
 const [positions,setPositions]=useState<Record<string,Point>>({});
 const [layout,setLayout]=useState<Layout>({identity:"",points:{},columns:{}});
 const [viewportSize,setViewportSize]=useState({width:0,height:0});
 const [loaded,setLoaded]=useState<{selection:string;relations:Relation[];errors:string[]}|null>(null);
 const viewport=useRef<HTMLDivElement>(null),drag=useRef<{key:string;x:number;y:number;point:Point}|null>(null);
 useCanvasWheel(viewport,(delta,point)=>setCamera(c=>zoomCanvas(c,point,delta,.15,2)));
 const marker=useId().replaceAll(":","");
 const schemas=useMemo(()=>[...new Set(groups.map(g=>g.schema))].sort(),[groups]);
 const current=useMemo(()=>schemas.includes(schema)?schema:schemas.includes("public")?"public":schemas[0]??"",[schemas,schema]);
 const tables=useMemo(()=>groups.filter(g=>g.schema===current),[groups,current]);
 const tableIndices=useMemo(()=>new Map(tables.map((table,index)=>[table.key,index])),[tables]);
 useEffect(()=>{
  const observer=new ResizeObserver(entries=>{
   setCardWidths(previous=>{let next=previous;for(const entry of entries){const key=(entry.target as HTMLElement).dataset.table!,width=entry.borderBoxSize?.[0]?.inlineSize??entry.contentRect.width+2;if(width>2&&next[key]!==width)next={...next,[key]:width}}return next});
  });
  viewport.current?.querySelectorAll('[data-table]').forEach(card=>observer.observe(card));
  return ()=>observer.disconnect();
 },[groups,current,loading]);
 const identity=schemaLayoutIdentity(groups);
 const stableLayout=useMemo(()=>layout.identity===identity?layout:extendLayout(layout,groups,positions),[layout,identity,groups,positions]);
 if(layout.identity!==identity)setLayout(stableLayout);
 const point=useCallback((key:string,index:number)=>positions[layoutId(tables[index])]??positions[key]??stableLayout.points[layoutId(tables[index])]??{x:0,y:0},[positions,tables,stableLayout]);
 useEffect(()=>{
  const element=viewport.current;if(!element)return;
  let initial: Camera = {x:36,y:36,scale:1};
  const observer=new ResizeObserver(entries=>{
   const {width,height}=entries[0].contentRect;
   if(width<=0 || height<=0)return;
   setViewportSize({width,height});
   // Refit an untouched view on rotation without resetting a manual pan or zoom.
   const previous = initial;
   const next = window.matchMedia("(max-width: 760px)").matches
    ? {x:14,y:18,scale:Math.max(.15,Math.min(1,(width-28)/290))}
    : {x:36,y:36,scale:1};
   setCamera(c=>c.x===previous.x && c.y===previous.y && c.scale===previous.scale ? next : c);
   initial=next;
  });
  observer.observe(element);return()=>observer.disconnect();
 },[]);
 useEffect(()=>{
  const ctrl=new AbortController();
  const sources:Source[]=JSON.parse(selection);
  void Promise.all(sources.map(async source=>{
   try{const data=await readExplorer<Relation[]>(cluster,source.id,{diagram:true},ctrl.signal);return {relations:data.map(r=>({...r,source:source.id})),error:''}}
   catch(e){return {relations:[],error:source.name+' — '+(e as Error).message}}
  })).then(result=>{if(!ctrl.signal.aborted)setLoaded({selection,relations:result.flatMap(r=>r.relations),errors:result.map(r=>r.error).filter(Boolean)})});
  return ()=>ctrl.abort();
 },[cluster,selection]);
 const ready=loaded?.selection===selection;
 const edges=useMemo(()=>{
  const lookup=new Map<string,Group[]>();
  for(const table of tables)for(const source of table.sources){const key=JSON.stringify([table.schema,table.name,source.id]);const list=lookup.get(key)??[];list.push(table);lookup.set(key,list)}
  const seen=new Set<string>();
  return (ready?loaded.relations:[]).flatMap(r=>{
   const from=lookup.get(JSON.stringify([r.schema,r.table,r.source]))??[],to=lookup.get(JSON.stringify([r.targetSchema,r.targetTable,r.source]))??[];
   return from.flatMap(a=>to.flatMap(b=>{const key=JSON.stringify([a.key,b.key,r.columns,r.targetColumns,r.required,r.unique]);if(seen.has(key))return [];seen.add(key);return [{a,b,r}]}));
  });
 },[ready,loaded,tables]);
 const rectangles:TableRect[]=useMemo(()=>tables.map((table,index)=>({...point(table.key,index),key:table.key,width:cardWidth(table),height:(showDatabases?51:35)+2+table.columns.length*26})),[tables,point,cardWidth,showDatabases]);
 const wires=useMemo(()=>edges.map(edge=>{
  const {a,b,r}=edge,p=point(a.key,tableIndices.get(a.key)!),q=point(b.key,tableIndices.get(b.key)!);
  const y=p.y+columnStart+Math.max(0,a.columns.findIndex(c=>c.name===r.columns[0]))*26,ty=q.y+columnStart+Math.max(0,b.columns.findIndex(c=>c.name===r.targetColumns[0]))*26;
  const path=relationshipPath(p,q,cardWidth(a),cardWidth(b),y,ty,a.key===b.key);
  return {...edge,...path,labelStartX:path.x<=p.x?path.x-36:path.x+14,labelEndX:path.tx>=q.x+cardWidth(b)?path.tx+14:path.tx-36};
 }),[edges,point,tableIndices,columnStart,cardWidth]);
 const geometry=useMemo(()=>JSON.stringify(wires.map(wire=>wire.d)),[wires]);
 const jumps=useMemo(()=>!interacting&&jumpState.geometry===geometry?jumpState.items:[],[interacting,jumpState,geometry]);
 const jumpsByLine=useMemo(()=>{const result=new Map<number,LineJump[]>();for(const jump of jumps){const list=result.get(jump.line)??[];list.push(jump);result.set(jump.line,list)}return result},[jumps]);
 const maskBounds={x:Math.min(0,...rectangles.map(r=>r.x))-160,y:Math.min(0,...rectangles.map(r=>r.y))-160,right:Math.max(0,...rectangles.map(r=>r.x+r.width))+160,bottom:Math.max(0,...rectangles.map(r=>r.y+r.height))+160};
 useEffect(()=>{
  if(interacting||view!=="diagram"||wires.length>80)return;
  let frame=0;
  const timer=setTimeout(()=>{frame=requestAnimationFrame(()=>{
   const paths=Array.from(viewport.current?.querySelectorAll<SVGPathElement>('[data-relationship-path]')??[]);
   if(paths.length<2){setJumpState({geometry,items:[]});return}
   const samples=paths.map(path=>{const length=path.getTotalLength(),count=Math.min(60,Math.max(2,Math.ceil(length/10)));return Array.from({length:count+1},(_,i)=>{const distance=length*i/count,p=path.getPointAtLength(distance);return {x:p.x,y:p.y,distance}})});
   const items=findLineCrossings(samples).map(({line,distance})=>{
    const path=paths[line],from=path.getPointAtLength(distance-7),to=path.getPointAtLength(distance+7),dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy);
    const cut=Array.from({length:5},(_,i)=>{const p=path.getPointAtLength(distance-7+i*3.5);return (i?'L':'M')+p.x+' '+p.y}).join(' ');
    return {line,cut,arc:`M${from.x} ${from.y} Q${(from.x+to.x)/2+dy/length*14} ${(from.y+to.y)/2-dx/length*14} ${to.x} ${to.y}`};
   });
   setJumpState({geometry,items});
  });},120);
  return()=>{clearTimeout(timer);cancelAnimationFrame(frame)};
 },[geometry,view,loading,interacting,wires.length]);
 function resetLayout(){setPositions({});setLayout(previous=>({identity:'',points:Object.fromEntries(Object.entries(previous.points).filter(([key])=>!tables.some(table=>layoutId(table)===key))),columns:Object.fromEntries(Object.entries(previous.columns).filter(([schema])=>schema!==current))}));setCamera({x:36,y:36,scale:1})}
 function fit(){const rect=viewport.current?.getBoundingClientRect();if(!rect||!tables.length)return;const points=tables.map((t,i)=>point(t.key,i)),left=Math.min(...points.map(p=>p.x)),top=Math.min(...points.map(p=>p.y)),right=Math.max(...tables.map((table,i)=>points[i].x+cardWidth(table))),bottom=Math.max(...tables.map((t,i)=>points[i].y+columnStart+1+t.columns.length*26));const scale=Math.min(1.2,Math.max(.15,Math.min((rect.width-80)/(right-left),(rect.height-80)/(bottom-top))));setCamera({x:40-left*scale,y:40-top*scale,scale})}
 function finishDrag(){if(motionFrame.current!==null){cancelAnimationFrame(motionFrame.current);motionFrame.current=null}pendingMotion.current?.();pendingMotion.current=null;drag.current=null;setInteracting(false)}
 useEffect(()=>()=>{if(motionFrame.current!==null)cancelAnimationFrame(motionFrame.current)},[]);
 return <div className={styles.diagram} data-view={view} data-interacting={interacting}>
  <div className={styles.viewSwitch} role="group" aria-label="Schema display">
   <button type="button" aria-label="Schema view" title="Schema view" aria-pressed={view==='schema'} onClick={()=>setView('schema')}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="8" y="2" width="8" height="5" rx="1"/><path d="M12 7v5M5 12h14M5 12v4m14-4v4"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="16" y="16" width="6" height="6" rx="1"/></svg></button>
   <button type="button" aria-label="Diagram view" title="Diagram view" aria-pressed={view==='diagram'} onClick={()=>setView('diagram')}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="2" y="3" width="7" height="7" rx="1.5"/><rect x="15" y="14" width="7" height="7" rx="1.5"/><path d="M9 6h5a4 4 0 0 1 4 4v4M5 10v4a4 4 0 0 0 4 4h6"/></svg></button>
  </div>
  <div className={styles.dock}><button type="button" className={styles.dockTrigger} aria-label="Schema controls" title="Schema controls"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="var(--paper,#fff)"/><circle cx="15" cy="12" r="2" fill="var(--paper,#fff)"/><circle cx="9" cy="18" r="2" fill="var(--paper,#fff)"/></svg></button><div className={styles.dockContent}><header className={styles.toolbar} role="toolbar" aria-label="Schema diagram controls"><label>Schema <RoundedSelect value={current} onChange={e=>{setSchema(e.target.value);setCamera({x:36,y:36,scale:1})}}>{schemas.map(s=><option key={s}>{s}</option>)}</RoundedSelect></label><label>Notation <RoundedSelect value={notation} onChange={e=>setNotation(e.target.value)}><option value="crow">Crow’s Foot</option><option value="uml">UML</option><option value="simple">Arrows</option></RoundedSelect></label><label className={styles.visibilityOption}><input type="checkbox" checked={showDatabases} onChange={e=>setShowDatabases(e.target.checked)}/>Database names</label><label className={styles.visibilityOption}><input type="checkbox" checked={showTypes} onChange={e=>setShowTypes(e.target.checked)}/>Data types</label><span>{tables.length} tables · {edges.length} relationships</span><button onClick={fit}>Fit view</button><button onClick={resetLayout}>Reset layout</button></header></div></div>
  {ready&&loaded.errors.length>0&&<div className={styles.warning} role="alert">{loaded.errors.join(' · ')}</div>}
  <div ref={viewport} hidden={view!=="diagram"} className={styles.viewport} tabIndex={0} aria-label="Schema diagram. Drag the background to pan. Drag tables to arrange them." onWheel={e=>{if(e.ctrlKey||e.metaKey)return;setCamera(c=>({...c,x:c.x-e.deltaX,y:c.y-e.deltaY}))}}
   onPointerDown={e=>{if(e.button!==0||(e.target as HTMLElement).closest('button'))return;const card=(e.target as HTMLElement).closest<HTMLElement>('[data-table]');const key=card?.dataset.table??'';drag.current={key,x:e.clientX,y:e.clientY,point:key?point(key,tables.findIndex(t=>t.key===key)):{x:camera.x,y:camera.y}};setInteracting(true);e.currentTarget.setPointerCapture(e.pointerId)}}
   onPointerMove={e=>{const d=drag.current;if(!d)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;
    const index=d.key?tableIndices.get(d.key):undefined;
    const id=index===undefined?'':layoutId(tables[index]);
    pendingMotion.current=()=>{if(d.key&&id)setPositions(p=>({...p,[id]:{x:d.point.x+dx/camera.scale,y:d.point.y+dy/camera.scale}}));else setCamera(c=>({...c,x:d.point.x+dx,y:d.point.y+dy}))};
    if(motionFrame.current===null)motionFrame.current=requestAnimationFrame(()=>{motionFrame.current=null;pendingMotion.current?.();pendingMotion.current=null});
   }} onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag}>

   {loading?<div className={styles.skeleton} aria-label="Loading schema">{[0,1,2].map(i=><div key={i}>{[0,1,2,3].map(j=><i key={j}/>)}</div>)}</div>:!tables.length?<p className={styles.empty}>Select databases with readable tables to build an ERD.</p>:<div className={styles.world} style={{transform:`translate(${camera.x}px,${camera.y}px) scale(${camera.scale})`}}>
    <svg className={styles.wires} width="1" height="1" aria-label="Foreign key relationships"><defs>
     {/* Keep symbols behind the path endpoint: the endpoint lies on the card
         boundary. Positive coordinates would put them underneath the card. */}
     <marker id={marker+'one'} viewBox="-34 0 34 18" markerWidth="34" markerHeight="18" refX="0" refY="9" orient="auto-start-reverse" markerUnits="userSpaceOnUse" overflow="visible"><path d="M-8 2V16 M-15 2V16"/></marker>
     <marker id={marker+'optional'} viewBox="-34 0 34 18" markerWidth="34" markerHeight="18" refX="0" refY="9" orient="auto-start-reverse" markerUnits="userSpaceOnUse" overflow="visible"><circle cx="-23" cy="9" r="4"/><path d="M-8 2V16"/></marker>
     <marker id={marker+'many'} viewBox="-34 0 34 18" markerWidth="34" markerHeight="18" refX="0" refY="9" orient="auto-start-reverse" markerUnits="userSpaceOnUse" overflow="visible"><path d="M-16 9L-2 2 M-16 9H-2 M-16 9L-2 16"/><circle cx="-27" cy="9" r="4"/></marker>
     <marker id={marker+'arrow'} viewBox="-12 0 12 12" markerWidth="12" markerHeight="12" refX="0" refY="6" orient="auto-start-reverse" markerUnits="userSpaceOnUse" overflow="visible"><path d="M-10 1L0 6L-10 11"/></marker>
     {wires.map((_,index)=>jumpsByLine.has(index)&&<mask key={index} id={marker+'jump'+index} maskUnits="userSpaceOnUse" x={maskBounds.x} y={maskBounds.y} width={maskBounds.right-maskBounds.x} height={maskBounds.bottom-maskBounds.y}><rect x={maskBounds.x} y={maskBounds.y} width={maskBounds.right-maskBounds.x} height={maskBounds.bottom-maskBounds.y} fill="white"/>{(jumpsByLine.get(index)??[]).map((jump,i)=><path key={i} d={jump.cut} style={{stroke:'black',strokeWidth:6,fill:'none',strokeLinecap:'butt'}}/>)}</mask>)}
    </defs>{wires.map(({a,b,r,d,y,ty,labelStartX,labelEndX},i)=><g key={i}><title>{r.name}: {a.name}.{r.columns.join(', ')} → {b.name}.{r.targetColumns.join(', ')}</title><path data-relationship-path="true" d={d} mask={jumpsByLine.has(i)?`url(#${marker+'jump'+i})`:undefined} markerStart={notation==='crow'?`url(#${marker+(r.unique?'optional':'many')})`:undefined} markerEnd={`url(#${marker+(notation==='crow'?(r.required?'one':'optional'):'arrow')})`}/>{notation==='uml'&&<><text x={labelStartX} y={y-10}>{r.unique?'0..1':'0..*'}</text><text x={labelEndX} y={ty-10}>{r.required?'1':'0..1'}</text></>}</g>)}{jumps.map((jump,i)=><g key={'jump'+i} data-line-jump="true" aria-hidden="true"><path d={jump.arc} className={styles.jumpHalo}/><path d={jump.arc} className={styles.jumpArc}/></g>)}</svg>
    {tables.map((table,index)=>{const p=point(table.key,index);return <SchemaCard key={table.key} table={table} x={p.x} y={p.y} width={targetWidth(table)} showDatabases={showDatabases} showTypes={showTypes}/>})}
   </div>}
  </div>
  {view==='schema'&&<div className={styles.schemaDetails} aria-label="Schema details" tabIndex={0}>{loading?<p>Loading schema…</p>:!tables.length?<p>No readable tables in this schema.</p>:<div className={styles.schemaGrid}>{tables.map(table=><article key={table.key}><header><strong>{table.schema}.{table.name}</strong><small>{table.sources.map(source=>source.name).join(', ')}</small></header><div className={styles.schemaTable}><table><thead><tr><th>Column</th><th>Type</th><th>Keys</th></tr></thead><tbody>{table.columns.map(column=><tr key={column.name}><td>{column.name}</td><td>{column.type}</td><td>{[column.primary?'PK':'',column.foreign?'FK':''].filter(Boolean).join(' · ')||'—'}</td></tr>)}</tbody></table></div></article>)}</div>}</div>}
  {view==='diagram'&&!loading&&tables.length>0&&<SchemaMinimap rectangles={rectangles} paths={wires.map(wire=>wire.d)} camera={camera} size={viewportSize} setCamera={setCamera}/>}
 </div>;
}
