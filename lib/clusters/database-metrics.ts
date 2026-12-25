import type { RegisteredDatabase } from './database-overview';

export type MetricPoint={at:number;value:number};
const numeric=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
export function percentile95(values:number[]):number|null {
  if(!values.length)return null;
  const sorted=[...values].sort((a,b)=>a-b);
  return sorted[Math.ceil(sorted.length*.95)-1];
}

export function databaseMetrics(databases:RegisteredDatabase[],now=Date.now()) {
  const sources=new Map<string,RegisteredDatabase>();
  for(const database of databases){
    const source=database.telemetry?.source||database.id;
    const previous=sources.get(source);
    if(!previous||Date.parse(database.verifiedAt)>Date.parse(previous.verifiedAt))sources.set(source,database);
  }
  const groups=[...sources.values()].map(database=>({id:database.id,name:database.name,queries:database.telemetry?.queryCalls}));
  const counts=groups.map(group=>group.queries).filter(numeric);
  const lag=[...sources.values()].map(database=>database.telemetry?.replicationLagMs).filter(numeric);
  const totals=new Map<string,number>(),lags=new Map<string,number>(),latencies:number[]=[];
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
  for(const event of events){
    if(numeric(event.queryCalls)){totals.set(event.source,event.queryCalls);series[0].push({at:event.time,value:[...totals.values()].reduce((a,b)=>a+b,0)});}
    if(event.managed)continue;
    latencies.push(event.latencyMs);series[1].push({at:event.time,value:percentile95(latencies)!});
    if(numeric(event.replicationLagMs)){lags.set(event.source,event.replicationLagMs);series[2].push({at:event.time,value:Math.max(...lags.values())});}
  }
  return {queries:counts.length?counts.reduce((a,b)=>a+b,0):null,p95:percentile95(latencies),lag:lag.length?Math.max(...lag):null,samples:latencies.length,groups,series,partialQueries:counts.length<sources.size};
}
