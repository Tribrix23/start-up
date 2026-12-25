export const MONITORING_INTERVAL_MS = 60 * 60 * 1000;
// Allow collection jitter, but never bridge a missed hourly observation.
export const MONITORING_MAX_GAP_MS = MONITORING_INTERVAL_MS * 1.5;

type CounterSample = {at:string;ok:boolean;reset:string|null};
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
