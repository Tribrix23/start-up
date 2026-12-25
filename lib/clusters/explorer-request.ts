// Keep dashboard fan-out within shared Starter Edge capacity. API/SDK callers
// still receive the backend's normal concurrency enforcement.
const queues=new Map<string,Promise<void>>();

function pause(ms:number,signal:AbortSignal){
 return new Promise<void>((resolve,reject)=>{
  signal.throwIfAborted();
  const abort=()=>{clearTimeout(timer);reject(signal.reason);};
  const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},ms);
  signal.addEventListener('abort',abort,{once:true});
 });
}

export function readExplorer<T>(cluster:string,id:string,body:object,signal:AbortSignal):Promise<T>{
 const previous=queues.get(cluster)??Promise.resolve();
 const result=previous.then(async()=>{
  signal.throwIfAborted();
  const timeout=AbortSignal.any([signal,AbortSignal.timeout(45000)]);
  const catalog=Object.keys(body).length===1&&'catalog' in body&&body.catalog===true;
  let legacyCatalog=false;
  for(let attempt=0;;attempt++){
   timeout.throwIfAborted();
   const response=await fetch(`/api/clusters/${cluster}/databases/${id}/explore`,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(legacyCatalog?{}:body),
    cache:'no-store',signal:AbortSignal.any([timeout,AbortSignal.timeout(19000)])
   });
   const data=await response.json();
   if(response.ok){
    // Older API releases return a table array and do not support empty-schema discovery.
    if(catalog&&Array.isArray(data))return {tables:data,schemas:[...new Set(data.map((table:{schema:string})=>table.schema))]} as T;
    return data as T;
   }
   if(catalog&&!legacyCatalog&&response.status===400&&data.error==='Invalid sharding request.'){
    legacyCatalog=true;
    continue;
   }
   if(response.status!==429||attempt>=24)throw Error(data.error||'Database unavailable.');
   const retry=Number(response.headers.get('retry-after'));
   await pause(Math.min(3000,Math.max(1000,Number.isFinite(retry)?retry*1000:1000)),timeout);
  }
 });
 const tail=result.then(()=>{},()=>{});
 queues.set(cluster,tail);
 void tail.then(()=>{if(queues.get(cluster)===tail)queues.delete(cluster);});
 return result;
}
