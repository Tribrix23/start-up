"use client";

import {useEffect,useId,useMemo,useRef,useState,type PointerEvent} from 'react';
import {ChartLine,CornersOut,PlugsConnected} from '@phosphor-icons/react';
import {MONITORING_INTERVAL_MS,MONITORING_MAX_GAP_MS} from '../../lib/clusters/monitoring';
import styles from './latency-chart.module.css';

type Point={at:string;ok:boolean;latency:number;connections:number};
type Series={id:string;name:string;adapter:string;samples:Point[]};
type XY={x:number;y:number}|null;
const colors=['var(--dashboard-accent)','var(--aqua)','#ed9238','#e56691','#4485ea','#9c60d8'];
export function databaseColor(index:number){return colors[index%colors.length]}
const ms=(n:number)=>n.toLocaleString(undefined,{maximumFractionDigits:1})+' ms';
const L=48,R=16,T=16,B=32;
function curve(points:XY[],baseline?:number){
 let d='',start=0;
 for(let i=0;i<points.length;i++){
  const p=points[i];if(!p)continue;
  const prev=points[i-1];
  if(!prev){start=p.x;d+=`M${p.x},${p.y}`;continue}
  const before=points[i-2]??prev,after=points[i+1]??p;
  const lo=Math.min(prev.y,p.y),hi=Math.max(prev.y,p.y),dx=(p.x-prev.x)/3;
  const clamp=(v:number)=>Math.max(lo,Math.min(hi,v));
  d+=`C${prev.x+dx},${clamp(prev.y+(p.y-before.y)/6)} ${p.x-dx},${clamp(p.y-(after.y-prev.y)/6)} ${p.x},${p.y}`;
  if(baseline!==undefined&&!points[i+1])d+=`V${baseline} H${start} Z`;
 }
 return d;
}
export default function MonitoringChart({series,now,hours,metric="latency"}:{series:Series[];now:number;hours:number;metric?:"latency"|"connections"}){
 const latency=metric==="latency";
 const format=latency?ms:(n:number)=>n.toLocaleString();
 const name=latency?"Latency":"Connections";
 const gradient=useId();
 const [highlight,setHighlight]=useState<string|null>(null);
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
  return {eligible,visible,ids,times,left:start,duration:now-start};
 },[series,now,hours,hidden]);
 const {eligible,visible,ids,left,duration,times}=data;
 const color=(id:string)=>databaseColor(ids.indexOf(id));
 const content=(expanded=false)=>{
 const {width:W,height:H}=dimensions[expanded?1:0];
 const peak=Math.max(latency?10:1,...visible.flatMap(d=>d.samples.filter(s=>s.ok).map(s=>s[metric])));
 const step=10**Math.floor(Math.log10(peak/4))/4;
 const max=latency?Math.ceil(peak*1.04/(4*step))*4*step:Math.ceil(peak/4)*4;
 const ticks=[0,.25,.5,.75,1];
 const timeTicks=W>900?[0,1/6,2/6,.5,4/6,5/6,1]:W>650?[0,.25,.5,.75,1]:W<370?[0,1]:[0,.5,1];
 const scaleY=(v:number)=>T+(H-T-B)*(1-v/max);
 const scaleX=(at:number)=>L+(at-left)/duration*(W-L-R);
 const target=left+duration*(hover??0);
 const time=hover===null||!times.length?null:times.reduce((a,b)=>Math.abs(b-target)<Math.abs(a-target)?b:a);
 const cursor=scaleX(time??left);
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
   const x=scaleX(sample.time),y=scaleY(sample[metric]);
   if(previous&&(missed||sample.time-previous.time>MONITORING_MAX_GAP_MS)){
    points.push(null);
    gaps.push('M'+scaleX(previous.time)+','+scaleY(previous[metric])+'L'+x+','+y);
   }
   points.push({x,y});dots.push({x,y});
   previous=sample;missed=false;
  }
  const path=curve(points);
  const area=curve(points,scaleY(0));
  return {...d,path,area,gaps,dots,nearest};
 });
 const hasGaps=plots.some(d=>d.gaps.length>0);
 const inspect=(event:PointerEvent<SVGSVGElement>)=>{
  const bounds=event.currentTarget.getBoundingClientRect();
  const x=(event.clientX-bounds.left)/bounds.width*W;
  setHover(Math.max(0,Math.min(1,(x-L)/(W-L-R))));
 };
 return <>
  <header className={styles.header}>
   <div><h2>{latency?<><ChartLine size={18}/>Probe latency</>:<><PlugsConnected size={18}/>Database connections</>}</h2>
    <span>{latency?"Monitoring queries in milliseconds":"Open connections at each probe"}{hasGaps?" · Dashed lines span missing readings":""}</span>
   </div>
   <div className={styles.actions}><span className={styles.live}><i/>Hourly</span>
    {expanded?<button onClick={()=>dialog.current?.close()} aria-label={"Close expanded "+metric+" chart"}>✕</button>
     :<button onClick={()=>dialog.current?.showModal()} aria-label={"Expand "+metric+" chart"}><CornersOut size={17}/></button>}
   </div>
  </header>
  <div className={styles.plot} onPointerLeave={e=>{if(e.pointerType!=="touch")setHover(null)}}>
   <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={name+" by database over time"} tabIndex={0}
     onBlur={()=>setHover(null)} onPointerDown={inspect} onPointerMove={inspect} onPointerCancel={()=>setHover(null)}
     onKeyDown={e=>{
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
       e.preventDefault();
       const forward=e.key==='ArrowRight';
       const next=times.filter(t=>time===null||(forward?t>time:t<time));
       if(next.length)setHover(((forward?Math.min(...next):Math.max(...next))-left)/duration);
      }
      if(e.key==='Escape')setHover(null);
     }}>
    {ticks.map(t=><g key={t}><line x1={L} x2={W-R} y1={scaleY(t*max)} y2={scaleY(t*max)} className={styles.grid}/><text x={L-10} y={scaleY(t*max)+4} textAnchor="end">{Math.round(t*max)}</text></g>)}
    {plots.map((d,index)=><g key={d.id} fill={color(d.id)} className={styles.series}
      opacity={highlight&&highlight!==d.id ? .22 : 1}>
     {d.area&&<>
       <defs><linearGradient id={gradient+"-"+expanded+"-"+index} x1="0" x2="0" y1="0" y2="1">
        <stop stopColor={color(d.id)} stopOpacity=".15"/><stop offset="1" stopColor={color(d.id)} stopOpacity=".005"/>
       </linearGradient></defs>
       <path d={d.area} fill={`url(#${gradient}-${expanded}-${index})`}/>
     </>}
     <path d={d.path} fill="none" stroke={color(d.id)} strokeWidth={2.2} className={styles.line}/>
     <path d={d.gaps.join(' ')} fill="none" stroke={color(d.id)} strokeDasharray="5 5" opacity={.55}/>
     {d.dots.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r={d.dots.length>48?1.6:2.5}/>)}
     {d.dots.length>0&&<circle cx={d.dots.at(-1)!.x} cy={d.dots.at(-1)!.y} r={6.5} opacity={.17}/>}
     {d.nearest?.ok&&<circle cx={scaleX(d.nearest.time)} cy={scaleY(d.nearest[metric])} r={4} stroke="white"/>}
    </g>)}
    {time!==null&&<line x1={cursor} x2={cursor} y1={T} y2={H-B} className={styles.crosshair}/>}
    {timeTicks.map(t=>{
      const label=t===0?(hours===168?"7d":hours+"h")+" ago":t===1?"Now":
       new Date(left+t*duration).toLocaleString([],hours>24?{month:"short",day:"numeric"}:{hour:"2-digit",minute:"2-digit"});
      return <text key={t} x={L+t*(W-L-R)} y={H-7} textAnchor={t===0?'start':t===1?'end':'middle'}>{label}</text>;
    })}
   </svg>
   {!plots.some(d=>d.dots.length)&&<p className={styles.empty}>{!eligible.length?"PostgreSQL monitoring only":visible.length?"Waiting for "+metric+" samples…":"Select a database below"}</p>}
   {time!==null&&<div className={styles.tooltip} style={{left:tooltipLeft,width:tooltipWidth}}><strong>{new Date(time).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})}</strong>{plots.map(d=>{const s=d.nearest;return <div key={d.id}><span style={{color:color(d.id)}}>●</span><span>{d.name}</span><b>{s?.ok?format(s[metric]):s?'Probe failed':'No sample'}</b></div>})}</div>}
  </div>
  <div className={styles.legend}>{eligible.map(d=>{
   const last=time===null?d.samples.at(-1):plots.find(plot=>plot.id===d.id)?.nearest;
   const stale=time===null&&last&&now-last.time>=MONITORING_MAX_GAP_MS;
   return <button key={d.id} type="button" onPointerEnter={()=>{if(!hidden.includes(d.id))setHighlight(d.id)}}
    onPointerLeave={()=>setHighlight(null)} aria-pressed={!hidden.includes(d.id)}
    onClick={()=>{setHighlight(null);setHidden(v=>v.includes(d.id)?v.filter(id=>id!==d.id):[...v,d.id])}}>
     <i style={{background:color(d.id)}}/><span>{d.name}</span>
     <strong>{stale?"Stale":last?.ok?format(last[metric]):"—"}</strong>
   </button>;
  })}</div>
 </>;
 };
 return <>
  <section ref={card} className={styles.card+" "+styles.performance+(latency?"":" "+styles.connections)}>{content()}</section>
  <dialog ref={dialog} className={styles.expanded+" "+styles.performance} aria-label={"Expanded "+metric+" chart"}>{content(true)}</dialog>
 </>;
}
