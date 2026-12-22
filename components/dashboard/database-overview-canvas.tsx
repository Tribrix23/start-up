"use client";

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowsOut, Minus, Plus, CornersOut } from '@phosphor-icons/react';
import { databaseProviderLabels, formatDatabaseBytes, type RegisteredDatabase } from '@/lib/clusters/database-overview';
import { layoutTopology, topologyLinkGeometry, type TopologyGraph } from '@/lib/clusters/topology';
import DatabaseProviderIcon from './database-provider-icon';
import styles from './topology-preview.module.css';

export default function DatabaseOverviewCanvas({databases,graph,topologyHref,unavailable}:{databases:RegisteredDatabase[];graph:TopologyGraph|null;topologyHref:string;unavailable:boolean}){
 const viewport=useRef<HTMLDivElement>(null),marker=useId().replaceAll(':','');
 const [view,setView]=useState<{zoom:number|null;x:number;y:number}>({zoom:null,x:0,y:0});
 const drag=useRef<{pointer:number;x:number;y:number;left:number;top:number}|null>(null);
 const [panning,setPanning]=useState(false);
 const [size,setSize]=useState({width:0,height:0});
 useEffect(()=>{const element=viewport.current;if(!element)return;const observer=new ResizeObserver(([entry])=>setSize({width:entry.contentRect.width,height:entry.contentRect.height}));observer.observe(element);return()=>observer.disconnect();},[]);
 const fallback=layoutTopology(databases.map(node=>node.id),graph?.edges??[]);
 const positions={...fallback,...graph?.positions};
 const links=topologyLinkGeometry((graph?.edges??[]).filter(edge=>edge.draft&&edge.position||databases.some(node=>node.id===edge.source)&&databases.some(node=>node.id===edge.target)),positions);
 const points=databases.map(node=>positions[node.id]);
 const left=points.length?Math.min(...points.map(p=>p.x-100),...links.map(link=>link.label.x-180)):0;
 const top=points.length?Math.min(...points.map(p=>p.y-90),...links.map(link=>link.label.y-95)):0;
 const right=points.length?Math.max(...points.map(p=>p.x+380),...links.map(link=>link.label.x+180)):1,bottom=points.length?Math.max(...points.map(p=>p.y+160),...links.map(link=>link.label.y+115)):1;
 const fitScale=Math.min(1,Math.max(0,size.width-48)/(right-left),Math.max(0,size.height-64)/(bottom-top));
 const scale=view.zoom??Math.max(size.width < 600 ? .15 : .85,fitScale);
 function zoom(next:number){setView(current=>({...current,zoom:Math.min(2,Math.max(.15,next))}));}
 const x=(size.width-(right-left)*scale)/2-left*scale,y=32+(size.height-32-(bottom-top)*scale)/2-top*scale;
 return <div className={styles.preview} ref={viewport} style={{backgroundPosition:`${view.x}px ${view.y}px`}} role="region" tabIndex={0} aria-label="Topology preview. Drag to pan; use arrow keys to explore." data-panning={panning}
  onPointerDown={event=>{if(!graph||event.button!==0||(event.target as Element).closest('a,button'))return;event.preventDefault();event.currentTarget.focus({preventScroll:true});drag.current={pointer:event.pointerId,x:event.clientX,y:event.clientY,left:view.x,top:view.y};event.currentTarget.setPointerCapture(event.pointerId);setPanning(true);}}
  onPointerMove={event=>{const point=drag.current;if(!point||point.pointer!==event.pointerId)return;setView(current=>({...current,x:point.left+event.clientX-point.x,y:point.top+event.clientY-point.y}));}}
  onPointerUp={event=>{if(drag.current?.pointer!==event.pointerId)return;drag.current=null;setPanning(false);event.currentTarget.releasePointerCapture(event.pointerId);}}
  onPointerCancel={()=>{drag.current=null;setPanning(false);}}
  onLostPointerCapture={()=>{drag.current=null;setPanning(false);}}
  onKeyDown={event=>{if(event.target!==event.currentTarget)return;const delta:Record<string,[number,number]>={ArrowLeft:[40,0],ArrowRight:[-40,0],ArrowUp:[0,40],ArrowDown:[0,-40]};if(delta[event.key]){event.preventDefault();const [dx,dy]=delta[event.key];setView(current=>({...current,x:current.x+dx,y:current.y+dy}));}else if(event.key==='Home'){event.preventDefault();setView({zoom:fitScale,x:0,y:0});}}}>
  <div className={styles.controls} role="group" aria-label="Preview zoom"><button type="button" disabled={!graph||scale<=.15} title="Zoom out" aria-label="Zoom out preview" onClick={()=>zoom(scale/1.2)}><Minus size={15}/></button><span>{Math.round(scale*100)}%</span><button type="button" disabled={!graph||scale>=2} title="Zoom in" aria-label="Zoom in preview" onClick={()=>zoom(scale*1.2)}><Plus size={15}/></button><button type="button" disabled={!graph} title="Fit topology" aria-label="Fit topology preview" onClick={()=>setView({zoom:fitScale,x:0,y:0})}><CornersOut size={15}/></button></div>
  <Link className={styles.open} href={topologyHref}><ArrowsOut size={13}/>Open topology</Link>
  {!graph?<div className={styles.loading} role="status" aria-busy={!unavailable}>{unavailable?'Topology unavailable. Retrying automatically.':<><span/><span/><span/></>}</div>:<div className={styles.world} style={{transform:`translate(${x+view.x}px,${y+view.y}px) scale(${scale})`,visibility:size.width?'visible':'hidden'}}>
   <svg className={styles.links} width={Math.max(1,right)} height={Math.max(1,bottom)} aria-hidden="true"><defs><marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#7367ed"/></marker></defs>{links.flatMap(({edge,segments})=>segments.map((path,index)=><path key={`${edge.id}-${index}`} d={path} stroke="#7367ed" strokeWidth="2" fill="none" markerEnd={edge.type==='sharding'?undefined:`url(#${marker})`}/>))}</svg>
   {links.map(({edge,label})=><Link className={`${styles.node} ${styles.policyCard}`} key={edge.id} href={topologyHref} title={edge.name} style={{left:label.x-140,top:label.y-55}}><div className={styles.heading}><Image src="/pollybase-symbol-transparent.png" alt="" width={26} height={26} sizes="96px"/><div><h2>{edge.name.trim()||'Policy'}</h2><p>{edge.type.charAt(0).toUpperCase()+edge.type.slice(1)}</p></div></div><footer>Pollybase policy</footer></Link>)}
   {databases.map(database=><article key={database.id} className={styles.node} style={{left:positions[database.id].x,top:positions[database.id].y}}><div className={styles.heading}><DatabaseProviderIcon adapter={database.adapter} size={23}/><div><h2><Link href={topologyHref}>{database.name}</Link></h2><p>{database.region||'Region unspecified'} · {databaseProviderLabels[database.adapter]??database.adapter}</p></div><span className={database.status==='connected'?styles.verified:styles.failed}>{database.status==='connected'?'VERIFIED':'CHECK FAILED'}</span></div><footer><span>{typeof database.capacityBytes==='number'?`${formatDatabaseBytes(database.capacityBytes)} used`:'Storage not measured'}</span><span>{database.status==='connected'?`${database.latencyMs} ms · TLS`:'Retest connection'}</span></footer></article>)}
  </div>}
 </div>;
}
