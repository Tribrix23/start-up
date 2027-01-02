import type { RegisteredDatabase } from './database-overview';

export type MetricPoint={at:number;value:number};
const numeric=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
export function percentile95(values:number[]):number|null {
  if(!values.length)return null;
  const sorted=[...values].sort((a,b)=>a-b);
  return sorted[Math.ceil(sorted.length*.95)-1];
}

export type ProbeHistory={id:string;samples:{at:string;ok:boolean;latency:number}[]};

// Managed counters are updated on every operation, with one sample per active hour.
// Carry an unchanged value across idle time only when all sources have a baseline.
export function queryWindow(databases:RegisteredDatabase[], readings:ReturnType<typeof databaseMetrics>, hours:number) {
  const start=readings.now-hours*3600000;
  const points=readings.series[0].filter(point=>point.at>=start);
  if(points.length || readings.queries===null || readings.partialQueries)return points;
  const snapshot={at:readings.now,value:readings.queries};
  const idle=databases.every(db=>{
    const last=db.telemetry?.samples?.at(-1);
    return db.adapter==="pollybase" && last && Date.parse(last.at)<=start && last.queryCalls===db.telemetry?.queryCalls;
  });
  return idle ? [{at:start,value:snapshot.value},snapshot] : [snapshot];
}

export function databaseMetrics(databases:RegisteredDatabase[],now=Date.now(),history:ProbeHistory[] = []) {
  const sources=new Map<string,RegisteredDatabase>();
  for(const database of databases){
    const source=database.telemetry?.source||database.id;
    const previous=sources.get(source);
    if(!previous||Date.parse(database.verifiedAt)>Date.parse(previous.verifiedAt))sources.set(source,database);
  }
  const groups=[...sources.values()].map(database=>({id:database.id,name:database.name,adapter:database.adapter,queries:database.telemetry?.queryCalls}));
  const counts=groups.map(group=>group.queries).filter(numeric);
  const totals=new Map<string,number>(),latencies:number[]=[];
  const events=databases.flatMap(database=>{
    const source=database.telemetry?.source||database.id;
    if(database.adapter==='pollybase'){
      // Record operations are counts, never connection latency measurements.
      const samples=database.telemetry?.samples??[];
      for(const sample of samples){
        if(Date.parse(sample.at)<now-86400000 && numeric(sample.queryCalls)) totals.set(source,sample.queryCalls);
      }
      return samples.map(sample=>({...sample,source,time:Date.parse(sample.at),managed:true}));
    }
    const samples=database.telemetry?.samples?.length?database.telemetry.samples:[{at:database.verifiedAt,latencyMs:database.latencyMs,queryCalls:null,replicationLagMs:null}];
    return samples.map(sample=>({...sample,source,time:Date.parse(sample.at),managed:false}));
  }).filter(sample=>Number.isFinite(sample.time)&&sample.time>=now-86400000&&(sample.managed||numeric(sample.latencyMs))).sort((a,b)=>a.time-b.time);
  const series:[MetricPoint[],MetricPoint[],MetricPoint[]]=[[],[],[]];
  // Providers report at different times. A source's first counter is a
  // baseline, not a burst of traffic since the previous database's check.
  const waiting=new Set(events.filter(event=>numeric(event.queryCalls)&&!totals.has(event.source)).map(event=>event.source));
  for(const event of events){
    if(numeric(event.queryCalls)){
      totals.set(event.source,event.queryCalls);
      waiting.delete(event.source);
      if(!waiting.size)series[0].push({at:event.time,value:[...totals.values()].reduce((a,b)=>a+b,0)});
    }
    if(event.managed)continue;
    latencies.push(event.latencyMs);series[1].push({at:event.time,value:percentile95(latencies)!});
  }
  // Count outcomes independently of latency. A failed probe has no usable timing.
  const ids=new Set(databases.filter(db=>db.adapter!=='mongo').map(db=>db.id));
  const probes=history.filter(db=>ids.has(db.id)).flatMap(db=>db.samples)
    .filter(sample=>typeof sample?.ok==='boolean')
    .map(sample=>({at:Date.parse(sample.at),ok:sample.ok,value:sample.latency}))
    .filter(point=>point.at>=now-86400000&&point.at<=now)
    .sort((a,b)=>a.at-b.at);
  const hourly=new Map<number,{at:number;passed:number;total:number;timed:number;sum:number;peak:number}>();
  let passed=0;
  for(const {at,ok,value} of probes){
    const hour=Math.min(23,Math.floor((now-at)/3600000));
    const bucket=hourly.get(hour)??{at,passed:0,total:0,timed:0,sum:0,peak:0};
    bucket.at=at;
    bucket.total++;
    if(ok){bucket.passed++;passed++;}
    if(ok && numeric(value)){
      bucket.timed++;
      bucket.sum+=value;
      bucket.peak=Math.max(bucket.peak,value);
    }
    hourly.set(hour,bucket);
  }
  series[2]=Array.from(hourly.values(),({at,passed,total})=>({at,value:100*passed/total}));
  const successRate=probes.length?100*passed/probes.length:null;
  // Preserve connection latency for provider-only clusters.
  const timed=probes.filter(probe=>probe.ok&&numeric(probe.value));
  const usingProbes=databases.some(db=>db.adapter==='pollybase')&&timed.length>0;
  if(usingProbes){
    latencies.length=0;
    series[1]=timed.map(({at,value})=>{
      latencies.push(value);
      return {at,value:percentile95(latencies)!};
    });
  }
  const buckets=[...hourly.values()];
  const timings=buckets.filter(bucket=>bucket.timed);
  const trends=[
    {label:"Probes",value:probes.length || null,unit:"",points:buckets.map(b=>b.total)},
    {label:"Avg. latency",value:timed.length ? timings.reduce((sum,b)=>sum+b.sum,0)/timed.length : null,unit:" ms",points:timings.map(b=>b.sum/b.timed)},
    {label:"Peak latency",value:timed.length ? Math.max(...timings.map(b=>b.peak)) : null,unit:" ms",points:timings.map(b=>b.peak)},
  ];
  return {now,trends,usingProbes,queries:counts.length?counts.reduce((a,b)=>a+b,0):null,p95:percentile95(latencies),successRate,passed,checks:probes.length,samples:latencies.length,groups,series,partialQueries:counts.length<sources.size};
}
