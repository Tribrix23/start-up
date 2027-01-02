"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowUpRight, CornersOut } from '@phosphor-icons/react';
import { databaseProviderLabels, type RegisteredDatabase } from '@/lib/clusters/database-overview';
import { resolveTopologyPositions, policyConfigurationStatus, topologyLinkGeometry, type TopologyGraph } from '@/lib/clusters/topology';
import useCanvasWheel,{zoomCanvas} from "./use-canvas-wheel";

import DatabaseProviderIcon from './database-provider-icon';
import editor from './workspace-topology.module.css';
import styles from './topology-preview.module.css';

export default function DatabaseOverviewCanvas({databases,graph,topologyHref,unavailable}:{databases:RegisteredDatabase[];graph:TopologyGraph|null;topologyHref:string;unavailable:boolean}){
 const viewport=useRef<HTMLDivElement>(null),marker=useId().replaceAll(':','');
 const [view,setView]=useState<{zoom:number|null;x:number;y:number}>({zoom:null,x:0,y:0});
 const drag=useRef<{pointer:number;x:number;y:number;left:number;top:number}|null>(null);
 const [panning,setPanning]=useState(false);
 const [size,setSize]=useState({width:0,height:0});
 useEffect(()=>{const element=viewport.current;if(!element)return;const observer=new ResizeObserver(([entry])=>setSize({width:entry.contentRect.width,height:entry.contentRect.height}));observer.observe(element);return()=>observer.disconnect();},[]);
 const edges=graph?.edges??[];
 const positions=resolveTopologyPositions(databases.map(db=>db.id),edges,graph?.positions);
 const links=topologyLinkGeometry(edges,positions);
 const policies=edges.map((edge,index)=>{
   const route=links.find(link=>link.edge.id===edge.id);
   const point=edge.position??(route ? {x:route.label.x-140,y:route.label.y-55} : {x:80+(index%3)*340,y:120+Math.floor(index/3)*160});
   return {edge,point};
 });
 const points=[...Object.values(positions),...policies.map(policy=>policy.point)];
 // A curved route can extend beyond both of its endpoints.
 const routes=useRef<SVGGElement>(null);
 const [bounds,setBounds]=useState<DOMRect|null>(null);
 const paths=links.map(link=>link.path).join(' ');
 useLayoutEffect(()=>{
   const group=routes.current;
   if(!group || !paths)return;
   const box=group.getBBox();
   const frame=requestAnimationFrame(()=>setBounds(box));
   return ()=>cancelAnimationFrame(frame);
 },[paths]);
 const left=Math.min(paths && bounds ? bounds.x : Infinity,...points.map(p=>p.x));
 const top=Math.min(...points.map(p=>p.y));
 const right=Math.max(paths && bounds ? bounds.x+bounds.width : -Infinity,...points.map(p=>p.x+280));
 const bottom=Math.max(...points.map(p=>p.y+110));
 // Keep the initial graph clear of the floating controls while allowing full-panel panning.
 const insetTop=52,insetBottom=16;
 const fitScale=Math.max(.001,Math.min(1,(size.width-32)/(right-left),(size.height-insetTop-insetBottom)/(bottom-top)));
 const scale=view.zoom??fitScale;
 const origin=(z:number)=>({x:(size.width-(right-left)*z)/2-left*z,y:(size.height+insetTop-insetBottom-(bottom-top)*z)/2-top*z});
 const {x,y}=origin(scale);
 const reset=()=>setView({zoom:null,x:0,y:0});
 useCanvasWheel(viewport,(delta,point)=>{if(!graph)return;setView(current=>{
  const oldScale=current.zoom??scale;
  const base=origin(oldScale),next=zoomCanvas({x:base.x+current.x,y:base.y+current.y,scale:oldScale},point,delta,Math.min(.15,fitScale),2),nextBase=origin(next.scale);
  return {zoom:next.scale,x:next.x-nextBase.x,y:next.y-nextBase.y};
 });});
 return <section className={styles.map}>
  <div className={styles.toolbar}>
   <h2>Cluster topology</h2>
   <Link className={styles.open} href={topologyHref}>Open topology <ArrowUpRight size={15}/></Link>
  </div>
  <div className={styles.preview} ref={viewport} style={{backgroundPosition:`${view.x}px ${view.y}px`}} role="region" tabIndex={0} aria-label="Topology preview. Drag to pan; use arrow keys to explore." data-panning={panning}
  onPointerDown={event=>{if(!graph||event.button!==0||(event.target as Element).closest('a,button'))return;event.preventDefault();event.currentTarget.focus({preventScroll:true});drag.current={pointer:event.pointerId,x:event.clientX,y:event.clientY,left:view.x,top:view.y};event.currentTarget.setPointerCapture(event.pointerId);setPanning(true);}}
  onPointerMove={event=>{const point=drag.current;if(!point||point.pointer!==event.pointerId)return;setView(current=>({...current,x:point.left+event.clientX-point.x,y:point.top+event.clientY-point.y}));}}
  onPointerUp={event=>{if(drag.current?.pointer!==event.pointerId)return;drag.current=null;setPanning(false);event.currentTarget.releasePointerCapture(event.pointerId);}}
  onPointerCancel={()=>{drag.current=null;setPanning(false);}}
  onLostPointerCapture={()=>{drag.current=null;setPanning(false);}}
  onKeyDown={event=>{if(event.target!==event.currentTarget)return;const delta:Record<string,[number,number]>={ArrowLeft:[40,0],ArrowRight:[-40,0],ArrowUp:[0,40],ArrowDown:[0,-40]};if(delta[event.key]){event.preventDefault();const [dx,dy]=delta[event.key];setView(current=>({...current,x:current.x+dx,y:current.y+dy}));}else if(event.key==='Home'){event.preventDefault();reset();}}}>
  {(view.zoom!==null||view.x!==0||view.y!==0)&&<button type="button" className={styles.reset} aria-label="Fit topology" onClick={()=>{reset();viewport.current?.focus({preventScroll:true});}}><CornersOut size={18}/></button>}
  {!graph?<div className={styles.loading} role="status" aria-busy={!unavailable}>{unavailable?'Topology unavailable. Retrying automatically.':<><span/><span/><span/></>}</div>:<div className={styles.world} data-compact={scale<.88} style={{transform:`translate(${x+view.x}px,${y+view.y}px) scale(${scale})`,visibility:size.width?'visible':'hidden'}}>
   <svg className={styles.links} width={Math.max(1,right)} height={Math.max(1,bottom)} aria-hidden="true">
     <defs><marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
     <g ref={routes}>{links.flatMap(({edge,segments})=>segments.map((path,index)=>
       <g key={edge.id+"-"+index}>
         <path d={path} stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" fill="none" markerEnd={edge.type==='sharding'?undefined:'url(#'+marker+')'}/>
       </g>
     ))}</g>
   </svg>
   {policies.map(({edge,point})=>
     <Link key={edge.id} className={editor.node+" "+editor.policyCard+" "+styles.card}
       href={topologyHref} title={edge.name} style={{left:point.x,top:point.y}}>
       <div className={editor.nodeHead}>
         <Image src="/pollybase-symbol-transparent.png" alt="" width={28} height={28} sizes="96px"/>
         <div><h2>{edge.name.trim()||"Policy"}</h2><p>{edge.type.charAt(0).toUpperCase()+edge.type.slice(1)}</p></div>
       </div>
       <div className={editor.nodeFoot}>{edge.draft ? policyConfigurationStatus(edge,true,databases).label : "Open policy in topology"}</div>
     </Link>
   )}
   {databases.map(database=>
     <article key={database.id} className={editor.node+" "+styles.card} style={{left:positions[database.id].x,top:positions[database.id].y}}>
       <div className={editor.nodeHead}>
         <DatabaseProviderIcon adapter={database.adapter} size={26}/>
         <div>
           <h2><Link href={topologyHref} title={database.name}>{database.name}</Link></h2>
           <p>{database.region||"Region unspecified"} · {databaseProviderLabels[database.adapter]??database.adapter}</p>
         </div>
       </div>
       <div className={editor.nodeFoot}>{database.status==="connected"?"Verified":"Not verified"}</div>
     </article>
   )}
  </div>}
 </div>
 </section>;
}
