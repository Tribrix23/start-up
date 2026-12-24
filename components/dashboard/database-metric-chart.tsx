"use client";
import { useState } from 'react';
import { ChartLine } from '@phosphor-icons/react';
import type { MetricPoint } from '@/lib/clusters/database-metrics';
import styles from './connected-overview.module.css';
import hoverStyles from './database-metric-chart.module.css';

export default function DatabaseMetricChart({points,label,empty,unit}:{points:MetricPoint[];label:string;empty:string;unit:string}) {
  const [hover,setHover]=useState<number|null>(null);
  const [pointer,setPointer]=useState<number|null>(null);
  if(!points.length)return <div className={styles.chartPlaceholder}><svg viewBox="0 0 900 185" preserveAspectRatio="none" aria-hidden="true">{[12,95,178].map(y=><line key={y} x1="0" y1={y} x2="900" y2={y} className={styles.gridLine}/>)}</svg><div><ChartLine size={24}/><strong>{empty}</strong><p>Refresh measurements to request the statistics available from your database.</p></div></div>;
  const first=points[0].at,last=points[points.length-1].at,max=Math.max(1,...points.map(point=>point.value))*1.1;
  const x=(at:number)=>last===first?450:(at-first)/(last-first)*900;
  const y=(value:number)=>178-value/max*166;
  const path=points.map((point,index)=>`${index?'L':'M'}${x(point.at).toFixed(2)},${y(point.value).toFixed(2)}`).join(' ');
  const format=(value:number)=>unit?`${Math.round(value).toLocaleString()} ${unit}`:Math.round(value).toLocaleString();
  const active=hover===null?null:points[Math.min(hover,points.length-1)];
  const cursor=pointer===null?(active?x(active.at):0):pointer*900;
  const anchor=hover===null?0:Math.min(hover,points.length-1);
  const left=Math.max(0,cursor<x(points[anchor].at)?anchor-1:anchor);
  const right=Math.min(points.length-1,left+1);
  const span=x(points[right].at)-x(points[left].at);
  const fraction=span?Math.max(0,Math.min(1,(cursor-x(points[left].at))/span)):0;
  const markerY=y(points[left].value)+(y(points[right].value)-y(points[left].value))*fraction;
  return <><div className={styles.chart}><div className={styles.ticks}>{[max,max/2,0].map((value,index)=><span key={index}>{format(value)}</span>)}</div><div className={hoverStyles.plot} tabIndex={0} role="group" aria-label={`${label}. Use left and right arrow keys to inspect readings.`}
    onPointerMove={event=>{const svg=event.currentTarget.querySelector('svg');if(!svg)return;const bounds=svg.getBoundingClientRect();const ratio=Math.max(0,Math.min(1,(event.clientX-bounds.left)/bounds.width));setPointer(ratio);const at=first+ratio*(last-first);let low=0,high=points.length-1;while(low<high){const mid=(low+high)>>1;if(points[mid].at<at)low=mid+1;else high=mid;}if(low>0&&at-points[low-1].at<points[low].at-at)low--;setHover(low);}}
    onPointerLeave={()=>{setHover(null);setPointer(null);}} onFocus={()=>{setPointer(null);setHover(points.length-1);}} onBlur={()=>{setHover(null);setPointer(null);}}
    onKeyDown={event=>{setPointer(null);if(event.key==='Escape'){setHover(null);return;}if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();setHover(current=>event.key==='Home'?0:event.key==='End'?points.length-1:Math.max(0,Math.min(points.length-1,(current??points.length-1)+(event.key==='ArrowLeft'?-1:1))));}}>
    <svg viewBox="0 0 900 185" preserveAspectRatio="none" role="img" aria-label={`${label}: ${points.length} measured snapshots`}>{[12,95,178].map(row=><line key={row} x1="0" y1={row} x2="900" y2={row} className={styles.gridLine}/>)}{points.length>1&&<path d={`${path} L${x(last)},178 L${x(first)},178 Z`} className={styles.chartArea}/>}<path d={path} className={styles.chartLine}/>{points.length===1&&<circle cx={x(first)} cy={y(points[0].value)} r="4" fill="currentColor"/>}{active&&<><line className={hoverStyles.cursor} x1={cursor} x2={cursor} y1={12} y2={178}/><circle className={hoverStyles.dot} cx={cursor} cy={markerY} r={4}/></>}</svg>
    {active&&<div className={hoverStyles.tooltip} aria-label="Nearest recorded sample" style={{left:`clamp(4px, calc(${cursor/9}% - ${cursor>450?212:-12}px), calc(100% - 204px))`}}><time>{new Date(active.at).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})}</time><div><span>{label}</span><strong>{format(active.value)}</strong></div></div>}
  </div></div><div className={styles.times}>{(last===first?[first]:[first,(first+last)/2,last]).map((time,index)=><span key={index}>{new Date(time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</span>)}</div></>;
}
