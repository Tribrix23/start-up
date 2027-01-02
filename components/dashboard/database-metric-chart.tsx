"use client";

import { useId, useState, type PointerEvent } from "react";
import { ChartLine } from "@phosphor-icons/react";
import type { MetricPoint } from "@/lib/clusters/database-metrics";
import s from "./database-metric-chart.module.css";

function geometry(points: MetricPoint[], padding: number, percentage=false) {
  const first=points[0].at, last=points[points.length-1].at;
  const values=points.map(p=>p.value);
  const low=Math.min(...values), high=Math.max(...values);
  const margin=Math.max(1,(high-low)*padding);
  const floor=percentage?0:Math.max(0,Math.floor(low-margin));
  const ceiling=percentage?100:floor+4*Math.max(1,Math.ceil((high+margin-floor)/4));
  const x=(at:number)=>first===last?50:100*(at-first)/(last-first);
  const y=(v:number)=>100*(ceiling-v)/(ceiling-floor);
  const path=points.map(({at,value},i)=>(i?"L":"M")+x(at).toFixed(3)+","+y(value).toFixed(3)).join(" ");
  return {first,last,floor,ceiling,x,y,path};
}

export function MetricPreview({points,percentage}:{points:MetricPoint[];percentage:boolean}) {
  const gradient=useId();
  if (!points.length) return null;
  const {path,first,last,y}=geometry(points,0.12,percentage);
  return <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
      <stop stopColor="currentColor" stopOpacity=".2"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/>
    </linearGradient></defs>
    {first===last ? <path d={"M50 "+y(points[0].value)+"h0.01"} stroke="currentColor" strokeWidth="5" strokeLinecap="round" vectorEffect="non-scaling-stroke"/> :
      <g className={s.reveal}>
        <path d={path+" L100,100 L0,100 Z"} fill={"url(#"+gradient+")"}/>
        <path d={path} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
      </g>}
  </svg>;
}

const time=(at:number,seconds=false)=>new Date(at).toLocaleTimeString(undefined,{hour:"2-digit",minute:"2-digit",second:seconds?"2-digit":undefined});

export default function DatabaseMetricChart({points,label,empty,unit}:{points:MetricPoint[];label:string;empty:string;unit:string}) {
  const [hover,setHover]=useState<number|null>(null);
  const gradient=useId();
  if(!points.length)return <div className={s.empty}><ChartLine size={26}/>{empty}</div>;
  const {first,last,floor,ceiling,x,y,path}=geometry(points,0.12,unit==="%");
  const format=(v:number)=>v.toLocaleString(undefined,{maximumFractionDigits:2})+(unit==="ms"?" ms":unit);
  const index=hover===null?points.length-1:Math.min(hover,points.length-1);
  const active=points[index], left=x(active.at)+"%";
  function inspect(event:PointerEvent<HTMLDivElement>){
    const rect=event.currentTarget.getBoundingClientRect();
    const at=first+(event.clientX-rect.left)/rect.width*(last-first);
    let lo=0,hi=points.length-1;
    while(lo<hi){const mid=(lo+hi)>>1;if(points[mid].at<at)lo=mid+1;else hi=mid;}
    if(lo>0&&at-points[lo-1].at<points[lo].at-at)lo--;
    setHover(lo);
  }
  const count=last===first?1:last-first<240000?3:5;
  return <div className={s.chart}>
    <div className={s.ticks}>{[4,3,2,1,0].map(i=><span key={i}>{format(floor+i*(ceiling-floor)/4)}</span>)}</div>
    <div className={s.plot} tabIndex={0} role="slider" aria-label={label+" reading"}
      aria-valuemin={1} aria-valuemax={points.length} aria-valuenow={index+1} aria-valuetext={time(active.at,true)+", "+format(active.value)}
      onPointerDown={inspect} onPointerMove={inspect} onPointerCancel={()=>setHover(null)}
      onPointerLeave={event=>{if(event.pointerType==="mouse")setHover(null);}}
      onFocus={event=>{if(event.currentTarget.matches(":focus-visible"))setHover(points.length-1);}} onBlur={()=>setHover(null)}
      onKeyDown={event=>{
        if(event.key==="Escape"){setHover(null);return;}
        const next=({ArrowLeft:index-1,ArrowDown:index-1,ArrowRight:index+1,ArrowUp:index+1,Home:0,End:points.length-1} as Record<string,number>)[event.key];
        if(next===undefined)return;
        event.preventDefault();setHover(Math.max(0,Math.min(points.length-1,next)));
      }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".2"/><stop offset="1" stopColor="currentColor" stopOpacity=".015"/>
        </linearGradient></defs>
        {[0,25,50,75,100].map(v=><line key={v} x2="100" y1={v} y2={v} stroke="var(--line)" strokeDasharray="3 4"/>)}
        <g className={s.reveal}>
          <path d={path+" L"+x(last)+",100 L"+x(first)+",100 Z"} fill={"url(#"+gradient+")"}/>
          <path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
        </g>
      </svg>
      <span className={s.marker} style={{left,top:y(active.value)+"%"}}/>
      {hover!==null&&<>
        <span className={s.cursor} style={{left}}/>
        <div className={s.tooltip} style={{left:"clamp(0px, calc("+left+" - 80px), 100% - 160px)"}}>
          <time>{new Date(active.at).toLocaleDateString(undefined,{month:"short",day:"numeric"})} · {time(active.at,true)}</time>
          <strong>{format(active.value)}</strong>
        </div>
      </>}
      <div className={s.times}>{Array.from({length:count},(_,i)=><span key={i}>{time(first+(last-first)*i/Math.max(count-1,1),last-first<240000)}</span>)}</div>
    </div>
  </div>;
}
