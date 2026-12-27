"use client";

import { useState } from "react";
import { ArrowCounterClockwise, ChartBar, CheckCircle, HardDrives, Heartbeat, Pulse } from "@phosphor-icons/react";
import type { MonitoringReport } from "@/lib/clusters/monitoring";
import DatabaseProviderIcon from "./database-provider-icon";
import MonitoringChart, { databaseColor } from "./latency-chart";
import { ProbeRing, Summary, Volume } from "./monitoring-performance";
import shared from "./monitoring-performance.module.css";
import s from "./monitoring-insights.module.css";

type Props = { report:MonitoringReport; hours:number; now:number };
type Row = MonitoringReport["rows"][number];
const count = (value:number|null)=>value?.toLocaleString()??"—";
const date = (time:number)=>new Date(time).toLocaleString([],{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});
function bytes(n:number|null){
  if(n===null)return "—";
  const unit=Math.max(0,Math.min(5,Math.floor(Math.log10(Math.max(n,1))/3)));
  return (n/1000**unit).toLocaleString(undefined,{maximumFractionDigits:1})+" "+["B","KB","MB","GB","TB","PB"][unit];
}
function DatabaseCell({row}:{row:Row}){
  return <th scope="row"><div><DatabaseProviderIcon adapter={row.adapter} size={17}/><span title={row.name}>{row.name}</span></div></th>;
}
function Status({row}:{row:Row}){
  const status=!row.supported?"Unsupported":!row.last?"Awaiting probe":!row.fresh?"Stale":row.current?"Reachable":"Probe failed";
  return <span className={s.status} data-status={status}>{status}</span>;
}

export function MonitoringOverview({report,hours,now}:Props){
  const {eligible,rows,totals,buckets}=report;
  const reachable=eligible.filter(r=>r.current).length;
  const observed=eligible.filter(r=>r.fresh).length;
  const detail=(key:"commits"|"rollbacks")=>totals[key]===null?"Needs two consecutive readings":
    eligible.filter(r=>r[key]!==null).length+" of "+eligible.length+" databases reporting";
  return <div className={shared.performance}>
    {eligible.length>0&&<>
      <div className={shared.summaries} key={hours}>
        <Summary title="Reachable databases" icon={<Heartbeat size={17}/>} color="var(--green)"
          value={observed?count(reachable):null} unit={"/ "+eligible.length}
          detail={observed===eligible.length?"Latest probe results":(eligible.length-observed)+" without a recent probe"}
          graphic={<ProbeRing ratio={reachable/eligible.length}/>}/>
        <Summary title="Committed transactions" icon={<CheckCircle size={17}/>} color="var(--dashboard-accent)"
          value={totals.commits?.toLocaleString()??null} detail={detail("commits")} graphic={<Volume values={buckets.map(b=>b.commits)}/>}/>
        <Summary title="Rolled back" icon={<ArrowCounterClockwise size={17}/>} color="var(--rollback)"
          value={totals.rollbacks?.toLocaleString()??null} detail={detail("rollbacks")} graphic={<Volume values={buckets.map(b=>b.rollbacks)}/>}/>
      </div>
      <MonitoringChart series={rows} now={now} hours={hours}/>
    </>}
    <section className={s.table}>
      <header><h2><Pulse size={18}/>Database health</h2><span>Hourly probes</span></header>
      <table>
        <thead><tr><th>Database</th><th>Status</th><th>Latest probe</th><th>Latency</th><th>Probes passed</th><th>Committed</th><th>Rolled back</th></tr></thead>
        <tbody>{rows.map(row=><tr key={row.id}>
          <DatabaseCell row={row}/>
          <td data-label="Status"><Status row={row}/></td>
          <td data-label="Latest probe">{row.last?<time dateTime={row.last.at}>{date(Date.parse(row.last.at))}</time>:"—"}</td>
          <td data-label="Latency">{row.current?row.current.latency.toLocaleString(undefined,{maximumFractionDigits:1})+" ms":"—"}</td>
          <td data-label="Probes passed">{row.samples.length?row.passed+" / "+row.samples.length:"—"}</td>
          <td data-label="Committed">{count(row.commits)}</td>
          <td data-label="Rolled back">{count(row.rollbacks)}</td>
        </tr>)}</tbody>
      </table>
      <footer>Health reflects the latest probe. Transaction counts cover valid intervals in the selected period.{rows.length!==eligible.length&&" MongoDB monitoring is unavailable."}</footer>
    </section>
  </div>;
}

function Storage({rows}:{rows:Row[]}){
  const [selected,select]=useState<string|null>(null);
  const ids=rows.map(r=>r.id).sort();
  const reporting=rows.filter(row=>row.current);
  const total=reporting.reduce((n,row)=>n+row.current!.bytes,0);
  const focus=reporting.find(r=>r.id===selected);
  const parts=rows.map(row=>({
    ...row,color:databaseColor(ids.indexOf(row.id)),share:total?(row.current?.bytes??0)*100/total:0,
  }));
  const shown=focus?.current?.bytes??(reporting.length?total:null);
  return <section className={s.storage}>
    <h2><HardDrives size={18}/>Database storage</h2>
    <p>{reporting.length} of {rows.length} databases reporting · Latest sizes</p>
    <div className={s.breakdown}>
      <div className={s.donut}>
        <svg viewBox="0 0 200 200" aria-hidden="true" fill="none" strokeWidth="20">
          <circle cx="100" cy="100" r="81" stroke="var(--hairline)" />
          <circle cx="100" cy="100" r="96" stroke="var(--muted)" opacity=".44" pathLength="120" strokeDasharray=".22 1.78" strokeWidth="4"/>
          {parts.map((part,index)=>{
            if(!part.share)return null;
            const offset=parts.slice(0,index).reduce((value,p)=>value+p.share,0);
            const gap=part.share===100?0:Math.min(.55,part.share/6);
            return <circle key={part.id} className={s.slice} cx="100" cy="100" r="81" pathLength="100" stroke={part.color}
              transform="rotate(-90 100 100)" strokeDasharray={(part.share-gap)+" 100"} strokeDashoffset={-offset}
              opacity={focus&&focus.id!==part.id ? .28 : 1} strokeWidth={focus?.id===part.id?24:20}/>;
          })}
        </svg>
        <div><strong>{bytes(shown)}</strong><span>{focus?.name??(reporting.length?"Total size":"No recent data")}</span></div>
      </div>
      <div className={s.legend}>
        {parts.map(row=><button key={row.id} type="button" disabled={!row.current} aria-pressed={row.id===focus?.id}
          onClick={()=>select(row.id===selected?null:row.id)}>
          <i style={{background:row.current?row.color:"var(--border)"}}/>
          <span title={row.name}>{row.name}</span><b>{bytes(row.current?.bytes??null)}</b>
          <small>{!row.current?<Status row={row}/>:total?row.share.toLocaleString(undefined,{maximumFractionDigits:1})+"%":"—"}</small>
        </button>)}
      </div>
    </div>
  </section>;
}

const operations=["inserts","updates","deletes"] as const;
const labels={inserts:"Inserted",updates:"Updated",deletes:"Deleted"};
function Activity({report,hours}:{report:MonitoringReport;hours:number}){
  const [active,setActive]=useState<number|null>(null);
  const {buckets,totals}=report;
  const bucket=active===null?null:buckets[active];
  const summary=bucket??totals;
  const sums=buckets.map(b=>operations.reduce((sum,key)=>sum+(b[key]??0),0));
  const peak=Math.max(...sums);
  const step=Math.max(1,10**Math.floor(Math.log10(Math.max(1,peak/4)))/2);
  const ceiling=Math.max(4,Math.ceil(peak/(4*step))*4*step);
  const missing=operations.every(key=>totals[key]===null);
  return <div className={s.activity}>
    <header>
      <div><h2><ChartBar size={18}/>Row activity</h2>
        <p>{bucket?date(bucket.from)+" – "+date(bucket.to):"Changes across reporting databases · "+(hours>24?"7-hour intervals":"Hourly intervals")}</p>
      </div>
      <div className={s.totals}>{operations.map(key=><span key={key}><i data-key={key}/>{labels[key]} <b>{count(summary[key])}</b></span>)}</div>
    </header>
    {!peak?<div className={s.empty}>{missing?"Row activity needs two consecutive readings.":"No row changes in the recorded intervals."}</div>:
      <div className={s.plot}>
        {[1,.75,.5,.25,0].map(t=><div key={t} className={s.tick} style={{bottom:t*100+"%"}}>
          <span>{Intl.NumberFormat(undefined,{notation:"compact",maximumFractionDigits:1}).format(ceiling*t)}</span>
        </div>)}
        <div className={s.columns} onPointerLeave={()=>setActive(null)} onBlur={()=>setActive(null)}>
          {buckets.map((b,i)=>{
            const values=operations.map(key=>b[key]??0);
            const empty=operations.every(key=>b[key]===null);
            return <button type="button" key={b.from} data-active={i===active}
              aria-label={date(b.from)+" to "+date(b.to)+", "+operations.map(key=>labels[key]+" "+(b[key]??"unavailable")).join(", ")}
              onPointerEnter={()=>setActive(i)} onFocus={()=>setActive(i)} onClick={()=>setActive(i)} onKeyDown={e=>{if(e.key==="Escape")setActive(null)}}>
              {empty?<span className={s.gap}/>:<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style={{animationDelay:i*12+"ms"}}>
                {operations.map((key,k)=><rect key={key} data-key={key} x="0" width="100" height={100*values[k]/ceiling}
                  y={100-100*values.slice(0,k+1).reduce((a,b)=>a+b,0)/ceiling}/>)}
              </svg>}
            </button>;
          })}
        </div>
        <div className={s.axis}>{[0,1,2,3,4].map(i=>{
          const at=buckets[0].from+hours*3600000*i/4;
          return <span key={i}>{i===0?(hours===168?"7d":hours+"h")+" ago":i===4?"Now":new Date(at).toLocaleString([],hours>24?{month:"short",day:"numeric"}:{hour:"2-digit",minute:"2-digit"})}</span>;
        })}</div>
      </div>}
  </div>;
}

export function MonitoringUsage({report,hours,now}:Props){
  const {eligible}=report;
  if(!eligible.length)return <section className={shared.unavailable}>Usage monitoring requires a PostgreSQL database.</section>;
  return <div className={shared.performance}>
    <div className={s.pair}>
      <Storage rows={eligible}/>
      <MonitoringChart metric="connections" series={eligible} now={now} hours={hours}/>
    </div>
    <section className={s.table}>
      <Activity key={hours} report={report} hours={hours}/>
      <table>
        <thead><tr><th>Database</th><th>Inserted</th><th>Updated</th><th>Deleted</th><th>Cache hit rate</th><th>Connections</th><th>Storage</th></tr></thead>
        <tbody>{eligible.map(row=><tr key={row.id}>
          <DatabaseCell row={row}/>
          {operations.map(key=><td key={key} data-label={labels[key]}>{count(row[key])}</td>)}
          <td data-label="Cache hit rate">{row.cache===null?"—":<div className={s.cache}>
            <span><i style={{transform:"scaleX("+row.cache+")"}}/></span>
            {(row.cache*100).toLocaleString(undefined,{maximumFractionDigits:1})}%
          </div>}</td>
          <td data-label="Connections">{count(row.current?.connections??null)}</td>
          <td data-label="Storage">{bytes(row.current?.bytes??null)}</td>
        </tr>)}</tbody>
      </table>
      <footer>Current storage and connection counts use probes from the last 90 minutes. A dash means the reading is unavailable.</footer>
    </section>
  </div>;
}
