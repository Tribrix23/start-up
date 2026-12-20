import { ChartLine } from '@phosphor-icons/react';
import type { MetricPoint } from '@/lib/clusters/database-metrics';
import styles from './connected-overview.module.css';

export default function DatabaseMetricChart({points,label,empty,unit}:{points:MetricPoint[];label:string;empty:string;unit:string}) {
  if(!points.length)return <div className={styles.chartPlaceholder}><svg viewBox="0 0 900 185" preserveAspectRatio="none" aria-hidden="true">{[12,95,178].map(y=><line key={y} x1="0" y1={y} x2="900" y2={y} className={styles.gridLine}/>)}</svg><div><ChartLine size={24}/><strong>{empty}</strong><p>Refresh measurements to request the statistics available from your database.</p></div></div>;
  const first=points[0].at,last=points[points.length-1].at,max=Math.max(1,...points.map(point=>point.value))*1.1;
  const x=(at:number)=>last===first?450:(at-first)/(last-first)*900;
  const y=(value:number)=>178-value/max*166;
  const path=points.map((point,index)=>`${index?'L':'M'}${x(point.at).toFixed(2)},${y(point.value).toFixed(2)}`).join(' ');
  const format=(value:number)=>unit?`${Math.round(value).toLocaleString()} ${unit}`:Math.round(value).toLocaleString();
  return <><div className={styles.chart}><div className={styles.ticks}>{[max,max/2,0].map((value,index)=><span key={index}>{format(value)}</span>)}</div><svg viewBox="0 0 900 185" preserveAspectRatio="none" role="img" aria-label={`${label}: ${points.length} measured snapshots`}><title>{`${label}. Latest reading: ${format(points[points.length-1].value)}`}</title>{[12,95,178].map(row=><line key={row} x1="0" y1={row} x2="900" y2={row} className={styles.gridLine}/>)}{points.length>1&&<path d={`${path} L${x(last)},178 L${x(first)},178 Z`} className={styles.chartArea}/>}<path d={path} className={styles.chartLine}/>{points.length===1&&<circle cx={x(first)} cy={y(points[0].value)} r="4" fill="currentColor"/>}</svg></div><div className={styles.times}>{(last===first?[first]:[first,(first+last)/2,last]).map((time,index)=><span key={index}>{new Date(time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</span>)}</div></>;
}
