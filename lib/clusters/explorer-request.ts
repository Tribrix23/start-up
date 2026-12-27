import type {Source} from './explorer';

// Two reads fit the shared Starter Edge allowance. Waiting requests can be
// canceled immediately so navigation never leaves obsolete work in the queue.
type Waiter={start:()=>void;cancel:()=>void};
const queues=new Map<string,{active:number;waiting:Waiter[]}>();

async function acquire(cluster:string,signal:AbortSignal):Promise<()=>void>{
 signal.throwIfAborted();
 let queue=queues.get(cluster);
 if(!queue){queue={active:0,waiting:[]};queues.set(cluster,queue)}
 const state=queue;
 await new Promise<void>((resolve,reject)=>{
  const entry:Waiter={
   start:()=>{signal.removeEventListener('abort',entry.cancel);state.active++;resolve()},
   cancel:()=>{
    state.waiting=state.waiting.filter(item=>item!==entry);
    if(!state.active&&!state.waiting.length)queues.delete(cluster);
    reject(signal.reason);
   }
  };
  if(state.active<2)entry.start();
  else {state.waiting.push(entry);signal.addEventListener('abort',entry.cancel,{once:true})}
 });
 return ()=>{
  state.active--;
  const next=state.waiting.shift();
  if(next)next.start();
  else if(!state.active)queues.delete(cluster);
 };
}

function pause(ms:number,signal:AbortSignal){
 return new Promise<void>((resolve,reject)=>{
  signal.throwIfAborted();
  const abort=()=>{clearTimeout(timer);reject(signal.reason);};
  const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},ms);
  signal.addEventListener('abort',abort,{once:true});
 });
}

export async function readExplorer<T>(cluster:string,id:string,body:object,signal:AbortSignal):Promise<T>{
 // Include queue time in the deadline. A slow provider cannot extend it.
 const timeout=AbortSignal.any([signal,AbortSignal.timeout(20000)]);
 const release=await acquire(cluster,timeout);
 try{
  const catalog=Object.keys(body).length===1&&'catalog' in body&&body.catalog===true;
  let legacyCatalog=false,retries=0;
  for(;;){
   timeout.throwIfAborted();
   const response=await fetch(`/api/clusters/${cluster}/databases/${id}/explore`,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(legacyCatalog?{}:body),
    cache:'no-store',signal:AbortSignal.any([timeout,AbortSignal.timeout(19000)])
   });
   const data=await response.json();
   if(response.ok){
    if(catalog&&Array.isArray(data))return {tables:data,schemas:[...new Set(data.map((table:{schema:string})=>table.schema))]} as T;
    return data as T;
   }
   if(catalog&&!legacyCatalog&&response.status===400&&data.error==='Invalid sharding request.'){
    legacyCatalog=true;
    continue;
   }
   if(response.status!==429||retries++>=2)throw Error(data.error||'Database unavailable.');
   const retry=Number(response.headers.get('retry-after'));
   await pause(Math.min(3000,Math.max(1000,Number.isFinite(retry)?retry*1000:1000)),timeout);
  }
 }finally{release()}
}
export async function collectExplorer<T>(sources: Source[], load: (source: Source) => Promise<T>, signal: AbortSignal, progress?:(data:{items:{source:Source;value:T}[];errors:string[];pending:boolean;completed:string[]})=>void) {
  const settled=new Map<string,{source:Source;value:T}|string>();
  const snapshot=()=>({
    items:sources.flatMap(source=>{const value=settled.get(source.id);return value&&typeof value!=='string'?[value]:[]}),
    errors:sources.flatMap(source=>{const value=settled.get(source.id);return typeof value==='string'?[value]:[]}),
    pending:settled.size<sources.length,
    completed:sources.filter(source=>settled.has(source.id)).map(source=>source.id),
  });
  let index=0;
  await Promise.all(Array.from({length:Math.min(2,sources.length)},async()=>{
    while(index<sources.length&&!signal.aborted){
      const source=sources[index++];
      try{settled.set(source.id,{source,value:await load(source)})}
      catch(error){settled.set(source.id,source.name+" — "+(error instanceof Error?error.message:"Read failed"))}
      if(!signal.aborted)progress?.(snapshot());
    }
  }));
  return snapshot();
}
