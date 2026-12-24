"use client";

import {useEffect,useMemo,useRef,useState} from 'react';
import {CornersOut} from '@phosphor-icons/react';
import {MONITORING_INTERVAL_MS,MONITORING_MAX_GAP_MS} from '../../lib/clusters/monitoring';
import styles from './latency-chart.module.css';

type Point={at:string;ok:boolean;latency:number};
type Series={id:string;name:string;adapter:string;samples:Point[]};
type XY={x:number;y:number}|null;
const colors=['#ec4848','#f48725','#e5b80b','#16ad70','#6556e8','#148dc7'];
const ms=(n:number)=>n.toLocaleString(undefined,{maximumFractionDigits:1})+' ms';
const L=48,R=16,T=16,B=32;
function curve(points:XY[]){
 let d='';
 for(let i=0;i<points.length;i++){
  const p=points[i];if(!p)continue;
  const prev=points[i-1];
  if(!prev){d+=`M${p.x},${p.y}`;continue}
  const before=points[i-2]??prev,after=points[i+1]??p;
  const lo=Math.min(prev.y,p.y),hi=Math.max(prev.y,p.y),dx=(p.x-prev.x)/3;
  const clamp=(v:number)=>Math.max(lo,Math.min(hi,v));
  d+=`C${prev.x+dx},${clamp(prev.y+(p.y-before.y)/6)} ${p.x-dx},${clamp(p.y-(after.y-prev.y)/6)} ${p.x},${p.y}`;
 }
 return d;
}
export default function LatencyChart({series,now,hours}:{series:Series[];now:number;hours:number}){
 const card=useRef<HTMLElement>(null),dialog=useRef<HTMLDialogElement>(null);
 const [dimensions,setDimensions]=useState([{width:1000,height:230},{width:1000,height:520}]);
 useEffect(()=>{
  const observer=new ResizeObserver(entries=>{
   for(const entry of entries){
    const index=entry.target.closest('dialog')?1:0;
    const {width,height}=entry.contentRect;
    if(width>0&&height>0)setDimensions(previous=>previous[index].width===width&&previous[index].height===height?previous:previous.map((size,i)=>i===index?{width,height}:size));
   }
  });
  for(const root of [card.current,dialog.current]){const svg=root?.querySelector('svg[role=img]');if(svg)observer.observe(svg)}
  return()=>observer.disconnect();
 },[]);
 const [hidden,setHidden]=useState<string[]>([]),[hover,setHover]=useState<number|null>(null);
 const data=useMemo(()=>{
  const start=now-hours*MONITORING_INTERVAL_MS;
  const eligible=series.filter(d=>d.adapter!=='mongo').map(d=>({...d,samples:d.samples
   .map(s=>({...s,time:Date.parse(s.at)})).filter(s=>s.time>=start&&s.time<=now).sort((a,b)=>a.time-b.time)}));
  const ids=eligible.map(d=>d.id).sort();
  const visible=eligible.filter(d=>!hidden.includes(d.id));
  const times=visible.flatMap(d=>d.samples.map(s=>s.time));
  const first=times.length?Math.min(...times):start,last=times.length?Math.max(...times):now;
  const duration=Math.max(last-first,MONITORING_INTERVAL_MS);
  const left=(first+last-duration)/2;
  return {eligible,visible,ids,left,duration};
 },[series,now,hours,hidden]);
 const {eligible,visible,ids,left,duration}=data;
 const color=(id:string)=>colors[ids.indexOf(id)%colors.length];
 const content=(expanded=false)=>{
 const {width:W,height:H}=dimensions[expanded?1:0];
 const max=Math.max(10,...visible.flatMap(d=>d.samples.filter(s=>s.ok).map(s=>s.latency)))*1.15;
 const scaleY=(v:number)=>T+(H-T-B)*(1-v/max);
 const scaleX=(at:number)=>L+(at-left)/duration*(W-L-R);
 const time=hover===null?null:left+duration*hover;
 const cursor=L+(hover??0)*(W-L-R);
 const tooltipWidth=Math.min(220,W-8);
 const tooltipLeft=Math.max(0,Math.min(W-tooltipWidth,cursor+tooltipWidth+14<=W?cursor+14:cursor-tooltipWidth-14));
 const plots=visible.map(d=>{
  const points:XY[]=[];
  const gaps:string[]=[];
  const dots:{x:number;y:number}[]=[];
  let previous:typeof d.samples[number]|undefined;
  let nearest:typeof previous;
  let missed=false;
  for(const sample of d.samples){
   if(time!==null&&Math.abs(sample.time-time)<=MONITORING_INTERVAL_MS/2&&(!nearest||Math.abs(sample.time-time)<Math.abs(nearest.time-time)))nearest=sample;
   if(!sample.ok){missed=true;continue}
   const x=scaleX(sample.time),y=scaleY(sample.latency);
   if(previous&&(missed||sample.time-previous.time>MONITORING_MAX_GAP_MS)){
    points.push(null);
    gaps.push('M'+scaleX(previous.time)+','+scaleY(previous.latency)+'L'+x+','+y);
   }
   points.push({x,y});dots.push({x,y});
   previous=sample;missed=false;
  }
  return {...d,path:curve(points),gaps,dots,nearest};
 });
 const hasGaps=plots.some(d=>d.gaps.length>0);
 return <>
  <header className={styles.header}><div><h2>Latency</h2><span>Probe duration (ms) · collected once per hour{hasGaps?" · Dashed lines span missing readings":""}</span></div><div className={styles.actions}><span className={styles.live}><i/>Hourly</span>{expanded?<button onClick={()=>dialog.current?.close()} aria-label="Close expanded latency chart">✕</button>:<button onClick={()=>dialog.current?.showModal()} aria-label="Expand latency chart"><CornersOut size={17}/></button>}</div></header>
  <div className={styles.plot} onPointerLeave={()=>setHover(null)}>
   <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Latency by database over time" tabIndex={0} onBlur={()=>setHover(null)} onKeyDown={e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();setHover(v=>Math.max(0,Math.min(1,(v??.5)+(e.key==='ArrowRight'?.02:-.02))))}if(e.key==='Escape')setHover(null)}} onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();setHover(Math.max(0,Math.min(1,((e.clientX-r.left)/r.width*W-L)/(W-L-R))))}}>
    {[0,.5,1].map(t=><g key={t}><line x1={L} x2={W-R} y1={scaleY(t*max)} y2={scaleY(t*max)} className={styles.grid}/><text x={L-10} y={scaleY(t*max)+4} textAnchor="end">{Math.round(t*max)}</text></g>)}
    {plots.map(d=><g key={d.id} fill={color(d.id)}>
     <path d={d.path} fill="none" stroke={color(d.id)} strokeWidth={1.8} className={styles.line}/>
     <path d={d.gaps.join(' ')} fill="none" stroke={color(d.id)} strokeDasharray="5 5" opacity={.55}/>
     {d.dots.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r={2.5}/>)}
     {d.nearest?.ok&&<circle cx={scaleX(d.nearest.time)} cy={scaleY(d.nearest.latency)} r={4} stroke="white"/>}
    </g>)}
    {time!==null&&<line x1={cursor} x2={cursor} y1={T} y2={H-B} className={styles.crosshair}/>}
    {(W<370?[0,1]:[0,.5,1]).map(t=><text key={t} x={L+t*(W-L-R)} y={H-7} textAnchor={t===0?'start':t===1?'end':'middle'}>{new Date(left+t*duration).toLocaleString([],{...(hours>24?{month:'short' as const,day:'numeric' as const}:{}),hour:'2-digit',minute:'2-digit'})}</text>)}
   </svg>
   {!plots.some(d=>d.dots.length)&&<p className={styles.empty}>{visible.length?"Waiting for latency samples…":"Select a database below"}</p>}
   {time!==null&&<div className={styles.tooltip} style={{left:tooltipLeft,width:tooltipWidth}}><strong>{new Date(time).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})}</strong>{plots.map(d=>{const s=d.nearest;return <div key={d.id}><span style={{color:color(d.id)}}>●</span><span>{d.name}</span><b>{s?.ok?ms(s.latency):s?'Probe failed':'No sample'}</b></div>})}</div>}
  </div>
  <div className={styles.legend}>{eligible.map(d=>{const last=time===null?d.samples.at(-1):plots.find(plot=>plot.id===d.id)?.nearest;return <button key={d.id} aria-pressed={!hidden.includes(d.id)} onClick={()=>setHidden(v=>v.includes(d.id)?v.filter(id=>id!==d.id):[...v,d.id])}><i style={{background:color(d.id)}}/><span>{d.name}</span><strong>{last?.ok?ms(last.latency):'—'}</strong></button>})}</div>
 </>;
 };
 return <><section ref={card} className={styles.card}>{content()}</section><dialog ref={dialog} className={styles.expanded} aria-label="Expanded latency chart">{content(true)}</dialog></>;
}
