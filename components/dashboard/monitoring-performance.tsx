"use client";

import { useId, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowsDownUp, ArrowDown, ArrowUp, ChartBar, Pulse, Timer, Database } from "@phosphor-icons/react";
import SpotlightCard from "@/components/landing/react-bits/SpotlightCard";
import { performanceReadings, type MonitoringDatabase } from "@/lib/clusters/monitoring";
import DatabaseProviderIcon from "./database-provider-icon";
import LatencyChart from "./latency-chart";
import s from "./monitoring-performance.module.css";

type Readings = ReturnType<typeof performanceReadings>;
const number = (value:number, digits=1)=>value.toLocaleString(undefined,{maximumFractionDigits:digits});
const tone = (color:string)=>({"--tone":color} as CSSProperties);

export function Volume({values}:{values:(number|null)[]}) {
  const peak = Math.max(1,...values.map(v=>v??0));
  const step = 120/values.length;
  return <svg aria-hidden="true" className={s.mini} viewBox="0 0 120 60">
    {values.map((value,i)=>{
      const height = value===null?2:Math.max(3,value/peak*54);
      const width = Math.min(step*.68,12);
      return <rect key={i} className={s.column} x={(i+.5)*step-width/2} y={57-height} width={width}
        height={height} rx={width/2} fill="currentColor" opacity={value===null ? .15 : value===0 ? .4 : 1}
        style={{animationDelay:i*16+"ms"}}/>;
    })}
  </svg>;
}

function Trend({values}:{values:(number|null)[]}) {
  const id = useId();
  const max = Math.max(1,...values.map(v=>v??0));
  const points = values.map((value,i)=>value===null?null:{
    x:values.length===1?60:4+i*112/(values.length-1), y:54-value/max*47,
  });
  return <svg className={s.mini+" "+s.trace} aria-hidden="true" viewBox="0 0 120 60">
    <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
      <stop stopColor="currentColor" stopOpacity=".24"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/>
    </linearGradient></defs>
    {points.map((point,i)=>{
      if(!point)return null;
      const prev = points[i-1];
      const mid = prev && (prev.x+point.x)/2;
      const line = prev ? `M${prev.x} ${prev.y} C${mid} ${prev.y} ${mid} ${point.y} ${point.x} ${point.y}` : "";
      return <g key={i}>
        {prev && <>
          <path d={line+" V60 H"+prev.x+" Z"} fill={"url(#"+id+")"}/>
          <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
        </>}
        {!points[i+1]&&<circle cx={point.x} cy={point.y} r={2.7} fill="currentColor"/>}
      </g>;
    })}
  </svg>;
}

export function ProbeRing({ratio}:{ratio:number}) {
  return <svg aria-hidden="true" className={s.ring} viewBox="0 0 80 80" fill="none" stroke="currentColor">
    <circle cx="40" cy="40" r="37" pathLength="120" strokeWidth="4" strokeDasharray=".65 1.35" opacity=".45"/>
    <circle cx="40" cy="40" r="29" strokeWidth="6" opacity=".13"/>
    <circle cx="40" cy="40" r="29" transform="rotate(-90 40 40)" pathLength="100" strokeWidth="6"
      className={s.arc} strokeDasharray="100" strokeDashoffset={100-ratio*100}/>
    <path d="M25 41H33L37 30L43 51L47 41H55" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
}

export function Summary({icon,title,value,unit,detail,graphic,color}:{
  icon:ReactNode;title:string;value:string|null;unit?:string;detail:string;graphic:ReactNode;color:string;
}) {
  return <SpotlightCard className={s.summary} style={tone(color)} theme="light" intensity={.32}
    spotlightColor={color} spotlightSize={160} flare={false} borderGlow={0} proximity={0}>
    <h2>{icon}{title}</h2>
    <div className={s.value}>{value??"—"}{value!==null&&unit&&<span>{unit}</span>}</div>
    <div className={s.caption}>{detail}</div>
    {value!==null&&graphic}
  </SpotlightCard>;
}

function Meter({value,peak,unit}:{value:number|null;peak:number;unit:string}) {
  if(value===null)return <span className={s.missing} aria-label="No reading">—</span>;
  const label = value>0&&value<.01?"<0.01":number(value,2);
  return <div className={s.meter}>
    <span><i style={{transform:"scaleX("+(peak?value/peak:0)+")"}}/></span>
    <b>{label} <small>{unit}</small></b>
  </div>;
}

const columns = {name:"Database",rate:"Avg. throughput",latency:"P95 latency"};
type Sort = keyof typeof columns;

function Comparison({rows,hours}:{rows:Readings["rows"];hours:number}) {
  const [sort,setSort] = useState<{key:Sort;asc:boolean}|null>(null);
  const sorted = sort?[...rows].sort((a,b)=>{
    const x=a[sort.key],y=b[sort.key];
    if(x===null||y===null)return x===y?0:x===null?1:-1;
    const delta=typeof x==="number"&&typeof y==="number"?x-y:String(x).localeCompare(String(y));
    return sort.asc?delta:-delta;
  }):rows;
  const peakRate=Math.max(0,...rows.map(r=>r.rate??0));
  const peakLatency=Math.max(0,...rows.map(r=>r.latency??0));
  return <section className={s.tableCard}>
    <header><h2><Database size={18}/>Database performance</h2>
      <div className={s.key}><span>Passed</span><span>Failed</span><span>No probe</span></div>
    </header>
    <table>
      <thead><tr>
        {(Object.keys(columns) as Sort[]).map(key=>{
          const active=sort?.key===key;
          const Icon=active?(sort.asc?ArrowUp:ArrowDown):ArrowsDownUp;
          return <th key={key} scope="col" aria-sort={active?(sort.asc?"ascending":"descending"):"none"}>
            <button type="button" onClick={()=>setSort({key,asc:active?!sort.asc:key==="name"})}>{columns[key]}<Icon size={13}/></button>
          </th>;
        })}
        <th scope="col">Probe history</th>
        <th scope="col">Probes passed</th>
      </tr></thead>
      <tbody>{sorted.map(row=><tr key={row.id}>
        <th scope="row"><div><DatabaseProviderIcon adapter={row.adapter} size={17}/><span title={row.name}>{row.name}</span></div></th>
        <td data-label={columns.rate}><Meter value={row.rate} peak={peakRate} unit="TPS"/></td>
        <td data-label={columns.latency}><Meter value={row.latency} peak={peakLatency} unit="ms"/></td>
        <td data-label="Probe history"><div className={s.history}>
          {row.history.map(({passed,checks},i)=>{
            const from=hours-i*hours/row.history.length;
            const to=from-hours/row.history.length;
            return <i key={i} data-result={!checks?"empty":checks===passed?"passed":"failed"}
              title={from+"–"+to+"h ago · "+(checks?passed+" of "+checks+" passed":"No probe")}/>;
          })}
        </div></td>
        <td data-label="Probes passed">{row.checks?<span>{row.passed} / {row.checks}</span>:"—"}</td>
      </tr>)}</tbody>
    </table>
    <footer>TPS counts committed transactions per second. Gaps, failed probes and counter resets are excluded from throughput.</footer>
  </section>;
}

export default function MonitoringPerformance({databases,now,hours}:{databases:MonitoringDatabase[];now:number;hours:number}) {
  const data = useMemo(()=>performanceReadings(databases,now,hours),[databases,now,hours]);
  const ratio=data.checks?data.passed/data.checks:0;
  if(!data.rows.length)return <section className={s.unavailable}>Performance monitoring requires a PostgreSQL database.</section>;
  return <div className={s.performance}>
    <div className={s.summaries} key={hours}>
      <Summary color="var(--dashboard-accent)" title="Committed transactions" icon={<ChartBar size={17}/>}
        value={data.commits===null?null:number(data.commits,0)} graphic={<Volume values={data.volume}/>}
        detail={data.reporting?data.reporting+" of "+data.rows.length+" databases reporting":"Needs two consecutive readings"}/>
      <Summary color="var(--aqua)" title="P95 probe latency" icon={<Timer size={17}/>}
        value={data.latency===null?null:number(data.latency)} unit="ms" graphic={<Trend values={data.trend}/>}
        detail={data.passed?number(data.passed)+" successful "+(data.passed===1?"probe":"probes"):"No successful probes"}/>
      <Summary color="var(--green)" title="Probe success" icon={<Pulse size={17}/>}
        value={data.checks?number(ratio*100):null} unit="%" graphic={<ProbeRing ratio={ratio}/>}
        detail={data.checks?data.passed+" of "+data.checks+" probes passed":"No probes in this period"}/>
    </div>
    <LatencyChart series={databases} now={now} hours={hours}/>
    <Comparison rows={data.rows} hours={hours}/>
  </div>;
}
