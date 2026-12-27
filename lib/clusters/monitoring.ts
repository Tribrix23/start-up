export const MONITORING_INTERVAL_MS = 60 * 60 * 1000;
// Allow collection jitter, but never bridge a missed hourly observation.
export const MONITORING_MAX_GAP_MS = MONITORING_INTERVAL_MS * 1.5;

type CounterSample = {at:string;ok:boolean;reset:string|null};
type PerformanceSample = CounterSample & {latency:number;commits:number};
export type PerformanceDatabase = {id:string;name:string;adapter:string;samples:PerformanceSample[]};
export function monitoringCounter<T extends CounterSample>(samples:T[],field:keyof T){
 let total=0,seconds=0;
 for(let i=1;i<samples.length;i++){
  const a=samples[i-1],b=samples[i],elapsed=(+new Date(b.at)-+new Date(a.at))/1000;
  if(!a.ok||!b.ok||a.reset!==b.reset||elapsed<=0||elapsed>MONITORING_MAX_GAP_MS/1000)continue;
  const difference=Number(b[field])-Number(a[field]);
  if(!Number.isFinite(difference)||difference<0)continue;
  total+=difference;seconds+=elapsed;
 }
 return seconds?{total,rate:total/seconds}:null;
}

// Preserve the latest observation per hour when displaying older, denser history.
export function hourlyMonitoringSamples<T extends {at:string}>(samples:T[]):T[]{
 const hours=new Map<number,T>();
 for(const sample of samples){
  const at=Date.parse(sample.at);
  if(!Number.isFinite(at))continue;
  const hour=Math.floor(at/MONITORING_INTERVAL_MS),previous=hours.get(hour);
  if(!previous||at>=Date.parse(previous.at))hours.set(hour,sample);
 }
 return [...hours.entries()].sort(([a],[b])=>a-b).map(([,sample])=>sample);
}

function p95(values:number[]) {
  return values.length ? values.sort((a,b)=>a-b)[Math.ceil(values.length*.95)-1] : null;
}

// The summary and its small charts use the same valid intervals as the per-database rates.
export function performanceReadings(databases:PerformanceDatabase[], now:number, hours:number) {
  const start = now - hours * MONITORING_INTERVAL_MS;
  const buckets = Array.from({length:Math.min(hours,24)},()=>({
    commits:null as number|null, latencies:[] as number[],
  }));
  const rows = databases.filter(db=>db.adapter!=='mongo').map(db=>{
    const samples = db.samples.filter(s=>Date.parse(s.at)>=start && Date.parse(s.at)<=now);
    const history = buckets.map(()=>({passed:0, checks:0}));
    const values:number[] = [];
    samples.forEach((sample,i)=>{
      const fraction = (Date.parse(sample.at)-start)/(now-start);
      const index = Math.min(buckets.length-1,Math.floor(fraction*buckets.length));
      const bucket = buckets[index];
      history[index].checks++;
      if(!sample.ok)return;
      history[index].passed++;
      bucket.latencies.push(sample.latency);
      values.push(sample.latency);
      if(i>0){
        const interval = monitoringCounter([samples[i-1],sample],'commits');
        if(interval)bucket.commits=(bucket.commits??0)+interval.total;
      }
    });
    const commits = monitoringCounter(samples,'commits');
    return {id:db.id,name:db.name,adapter:db.adapter,history,passed:values.length,checks:samples.length,
      rate:commits?.rate??null,commits:commits?.total??null,latency:p95(values)};
  });
  const reporting = rows.filter(row=>row.commits!==null);
  const latencies = buckets.flatMap(b=>b.latencies);
  return {
    rows, reporting:reporting.length,
    commits:reporting.length?reporting.reduce((n,row)=>n+row.commits!,0):null,
    latency:p95(latencies), passed:latencies.length, checks:rows.reduce((n,row)=>n+row.checks,0),
    volume:buckets.map(b=>b.commits), trend:buckets.map(b=>p95(b.latencies)),
  };
}

export type MonitoringSample = PerformanceSample & {
  rollbacks:number; bytes:number; connections:number; hits:number; reads:number;
  inserts:number; updates:number; deletes:number;
};
export type MonitoringDatabase = Omit<PerformanceDatabase,"samples"> & {samples:MonitoringSample[]};
export type MonitoringReport = ReturnType<typeof monitoringReport>;

const changes = ["commits","rollbacks","inserts","updates","deletes"] as const;
type Change = typeof changes[number];
const emptyTotals = ():Record<Change,number|null>=>({
  commits:null,rollbacks:null,inserts:null,updates:null,deletes:null,
});
function addChange(totals:Record<Change,number|null>, key:Change, amount:number) {
  totals[key]=(totals[key]??0)+amount;
}

// Gauges describe the latest probe. Counters describe only complete intervals in the selected range.
export function monitoringReport(databases:MonitoringDatabase[], now:number, hours:number) {
  const start=now-hours*MONITORING_INTERVAL_MS;
  const count=Math.min(hours,24);
  const width=(now-start)/count;
  const buckets=Array.from({length:count},(_,i)=>({from:start+i*width,to:start+(i+1)*width,...emptyTotals()}));
  const totals=emptyTotals();
  const rows=databases.map(db=>{
    const supported=db.adapter!=="mongo";
    const history=supported?hourlyMonitoringSamples(db.samples).filter(s=>Date.parse(s.at)<=now):[];
    const last=history.at(-1);
    const fresh=!!last && now-Date.parse(last.at)<MONITORING_MAX_GAP_MS;
    const current=fresh&&last?.ok?last:null;
    const samples=history.filter(s=>Date.parse(s.at)>=start);
    const values=emptyTotals();
    let hits=0,reads=0;
    for(let i=1;i<samples.length;i++){
      const pair=[samples[i-1],samples[i]];
      const index=Math.min(count-1,Math.floor((Date.parse(samples[i].at)-start)/width));
      for(const field of changes){
        const delta=monitoringCounter(pair,field);
        if(!delta)continue;
        addChange(values,field,delta.total);
        addChange(buckets[index],field,delta.total);
        addChange(totals,field,delta.total);
      }
      const hit=monitoringCounter(pair,"hits"),read=monitoringCounter(pair,"reads");
      if(hit&&read){hits+=hit.total;reads+=read.total}
    }
    return {...db,samples,last,fresh,current,supported,...values,
      passed:samples.filter(s=>s.ok).length,cache:hits+reads?hits/(hits+reads):null};
  });
  return {rows,totals,buckets,eligible:rows.filter(row=>row.supported)};
}
