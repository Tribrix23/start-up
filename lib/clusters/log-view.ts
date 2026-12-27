export type LogEntry={trace?:{admissionMs:number;checkouts:number;checkoutMs:number;problem?:string;connectionId?:string;route?:string}|null;id:string;at:string;severity:'info'|'warning'|'error';source:string;message:string;method:string|null;path:string|null;status:number|null;durationMs:number|null;requestId:string|null};
export type LogFilters={range:string;q:string;levels:string[];sources:string[]|null;method:string;status:string;from:string;to:string};
export type LogSnapshot={health?:{requests:number;failed:number;throttled:number;p95:number|null;providerIssues:number};recovery?:{cascade?:{jobId:string;state:string;since:string;attempts:number}|null;pending:number;oldest:string|null;requestId:string|null};entries:LogEntry[];total:number;hasMore:boolean;sources:{source:string;count:number}[];levels:Record<string,number>;histogram:{bucket:number;count:number;errors:number;warnings:number}[];from:string;to:string;observedAt:string;pollIntervalMs:number};
export const logRanges=[{value:'15',label:'Last 15 minutes'},{value:'60',label:'Last 60 minutes'},{value:'1440',label:'Last 24 hours'},{value:'10080',label:'Last 7 days'}];
export const defaultLogFilters=():LogFilters=>({range:'60',q:'',levels:[],sources:null,method:'',status:'',from:'',to:''});
export function logQuery(filters:LogFilters,now:number,before?:LogEntry){
 const to=filters.range==='custom'?new Date(filters.to).getTime():now;
 const from=filters.range==='custom'?new Date(filters.from).getTime():to-Number(filters.range)*60000;
 if(!Number.isFinite(from)||!Number.isFinite(to)||from>=to||to-from>604800000)throw Error('Choose a valid time range of up to seven days.');
 const query=new URLSearchParams({from:new Date(from).toISOString(),to:new Date(to).toISOString(),limit:'100'});
 if(filters.q.trim())query.set('q',filters.q.trim());
 if(filters.levels.length)query.set('levels',filters.levels.join(','));
 if(filters.sources!==null)query.set('sources',filters.sources.length?filters.sources.join(','):'__none__');
 if(filters.method)query.set('method',filters.method);
 if(filters.status)query.set('status',filters.status);
 if(before){query.set('beforeAt',before.at);query.set('beforeId',before.id);}
 return query;
}
export function mergeLogEntries(incoming:LogEntry[],previous:LogEntry[],max=2000){
 const rows=new Map(previous.map(row=>[row.id,row]));
 for(const row of incoming){
  const existing=rows.get(row.id);
  // Polls deserialize the same trace into a fresh object every three seconds.
  if(!existing||Object.keys(row).some(key=>key==='trace'
   ? JSON.stringify(row.trace)!==JSON.stringify(existing.trace)
   : row[key as keyof LogEntry]!==existing[key as keyof LogEntry]))rows.set(row.id,row);
 }
 const fraction=(at:string)=>(at.match(/\.(\d+)/)?.[1]??'').padEnd(9,'0');
 return [...rows.values()].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)||fraction(b.at).localeCompare(fraction(a.at))||b.id.localeCompare(a.id)).slice(0,max);
}
export const logRowHeight=60;
export function logRenderWindow(count:number,scrollTop:number,height=570){
 const visible=Math.ceil(height/logRowHeight),start=Math.min(Math.max(0,count-visible),Math.max(0,Math.floor(Math.max(0,scrollTop-38)/logRowHeight)-8));
 const end=Math.min(count,start+visible+16);
 return {start,end,top:start*logRowHeight,bottom:Math.max(0,count-end)*logRowHeight};
}
export function validLogFilters(value:unknown):value is LogFilters{
 if(!value||typeof value!=='object')return false;
 const f=value as LogFilters;
 return ['15','60','1440','10080','custom'].includes(f.range)&&typeof f.q==='string'&&f.q.length<=200&&Array.isArray(f.levels)&&f.levels.length<=3&&f.levels.every(s=>['info','warning','error'].includes(s))&&(f.sources===null||Array.isArray(f.sources)&&f.sources.length<=20&&f.sources.every(s=>typeof s==='string'&&s.length<=100))&&['','GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS'].includes(f.method)&&['','2xx','3xx','4xx','5xx'].includes(f.status)&&typeof f.from==='string'&&typeof f.to==='string'&&(f.range!=='custom'||Number.isFinite(Date.parse(f.from))&&Number.isFinite(Date.parse(f.to))&&Date.parse(f.from)<Date.parse(f.to)&&Date.parse(f.to)-Date.parse(f.from)<=604800000);
}
