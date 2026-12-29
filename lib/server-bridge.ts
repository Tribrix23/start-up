import { timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { resolveDataRoute } from './regional-routing.ts';
import { developmentBridge, developmentCookie, developmentLocation, developmentRequestCookies } from './development-bridge.ts';

export const frontend = () => process.env.POLLYBASE_ROLE === 'frontend';
export const apiServer = () => process.env.POLLYBASE_ROLE === 'api';
const authHeader = 'x-pollybase-bridge';
const clientHeader = 'x-pollybase-visitor';

function key() {
  const value = process.env.POLLYBASE_BRIDGE_KEY;
  if (!value || !/^[0-9a-f]{64}$/.test(value)) throw new Error('Invalid POLLYBASE_BRIDGE_KEY');
  return value;
}

export function trustedFrontend(headers: Headers) {
  const value = headers.get(authHeader);
  return apiServer() && !!value && /^[0-9a-f]{64}$/.test(value) &&
    timingSafeEqual(Buffer.from(value), Buffer.from(key()));
}

export function visitor(headers: Headers) {
  const ip = headers.get(clientHeader);
  return ip && isIP(ip) && trustedFrontend(headers) ? ip : '';
}

export function callApi(path: string, source: Headers, request?: Request) {
  return sendApi(path, source, request, process.env.POLLYBASE_API_ORIGIN, key());
}

function sendApi(path:string, source:Headers, request:Request|undefined, origin:string|undefined, bridgeKey:string,reservation?:string) {
  if (!frontend() || !origin || !origin.startsWith('https://') ||
      new URL(origin).origin !== origin || origin === process.env.PUBLIC_ORIGIN)
    throw new Error('Expected a distinct HTTPS POLLYBASE_API_ORIGIN');
  const url = new URL(path, origin);
  if (url.origin !== origin || !url.pathname.startsWith('/api/') || url.username || url.password)
    throw new Error('Invalid API path');
  const headers = new Headers({[authHeader]:bridgeKey});
  const development = developmentBridge();
  if (development && request && !['GET','HEAD','OPTIONS'].includes(request.method) &&
      (source.get('origin') !== development.local.origin || source.get('sec-fetch-site') === 'cross-site')) {
    throw Error('Invalid local request origin');
  }
  // Incoming client headers cannot set the reservation ID.
  if (reservation) headers.set('x-pollybase-reservation',reservation);
  if (!request) headers.set('x-pollybase-render','1');
  for (const name of ['cookie','user-agent','sec-ch-ua-model','sec-ch-ua-platform-version',
    ...(request ? ['origin','sec-fetch-site','authorization','content-type','accept','idempotency-key','if-match'] : [])]) {
    const value = source.get(name);
    if (value !== null) headers.set(name, name === 'cookie' && development
      ? developmentRequestCookies(value) : value);
  }
  const ip = process.env.VERCEL === '1' && source.get('x-vercel-forwarded-for');
  if (development && headers.has('origin')) headers.set('origin', development.target.origin);
  if (ip && isIP(ip)) headers.set(clientHeader, ip);
  const timeout = AbortSignal.timeout(85000);
  return fetch(url, {
    method: request?.method ?? 'GET', headers, cache:'no-store', redirect:'manual',
    body:request?.body ?? undefined, duplex:'half',
    signal:request ? AbortSignal.any([request.signal,timeout]) : timeout,
  } as RequestInit);
}

export async function readApi<T>(path:string, headers:Headers):Promise<T> {
  const response = await callApi(path,headers);
  if (!response.ok) throw new Error('Pollybase API unavailable');
  return response.json();
}

// Reserve account quota centrally, then let the regional API create the
// connection and queue its database in a single local transaction.
async function provisionPartition(path:string, request:Request, target:{origin:string;key:string}, region:string) {
  const endpoint=path.split('?')[0].replace(/\/$/,'');
  const read=new Request(request.url,{headers:request.headers,signal:request.signal});
  const inventory=await sendApi(endpoint,read.headers,read,target.origin,target.key);
  if (!inventory.ok || inventory.headers.get('x-pollybase-api-region')!==region) {
    await inventory.body?.cancel();
    throw Error('Regional inventory unavailable');
  }
  const local=await inventory.json();
  if(local.region!==region || !local.configured)throw Error('Regional provisioning unavailable');
  const reserved=await callApi(endpoint,request.headers,request);
  if(!reserved.ok) return new Response(reserved.body,{status:reserved.status,headers:{'content-type':'application/json','cache-control':'no-store'}});
  const pending=()=>Response.json({error:'Storage was reserved. Regional provisioning is unconfirmed. Check Databases before retrying.'},{status:503,headers:{'cache-control':'no-store'}});
  try{
    const {id}=await reserved.json();
    if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))return pending();
    const account=await callApi(endpoint,read.headers,read);
    if(!account.ok)return pending();
    const snapshot=await account.json();
    const record=snapshot.databases?.find((d:{id:string})=>d.id===id);
    if(snapshot.region!==region || record?.state!=='ready' || !Number.isSafeInteger(record.capacityBytes))return pending();
    for(let attempt=0;attempt<2;attempt++){
      const create=new Request(request.url,{method:'POST',headers:request.headers,body:JSON.stringify({name:record.name,capacityBytes:record.capacityBytes})});
      const response=await sendApi(endpoint,create.headers,create,target.origin,target.key,id).catch(()=>null);
      if(!response)continue;
      if(response.headers.get('x-pollybase-api-region')!==region)return pending();
      if(response.ok){
        const result=await response.json();
        if(result.id!==id || result.state!=='provisioning')return pending();
        return Response.json(result,{status:response.status,headers:{'cache-control':'no-store','x-pollybase-api-region':region}});
      }
      await response.body?.cancel();
      if(response.status<500)break;
    }
  }catch{return pending()}
  return pending();
}

// Wait for the local authorization snapshot before opening the new workspace.
// Never replay a successful cluster creation if a readiness probe fails.
async function waitForWorkspace(response:Response, request:Request) {
  const {cluster} = await response.clone().json();
  if (typeof cluster?.id !== 'string' || cluster.id[14] !== '8') return;
  const route = await resolveDataRoute('/api/clusters/'+cluster.id+'/managed-databases',p=>callApi(p,new Headers()));
  if (!route || route.missing || route.region !== cluster.region) return;
  const signal = AbortSignal.any([request.signal,AbortSignal.timeout(8500)]);
  const read = new Request(request.url,{headers:request.headers,signal});
  for (let attempt=0;attempt<12 && !signal.aborted;attempt++) {
    const probe=await sendApi(route.path,read.headers,read,route.target.origin,route.target.key);
    await probe.body?.cancel();
    if (probe.headers.get('x-pollybase-api-region') !== route.region || probe.ok ||
        ![401,403,404,503].includes(probe.status)) return;
    await new Promise(resolve=>setTimeout(resolve,600));
  }
}

export async function relayApi(path:string, request:Request) {
  try {
    const route = await resolveDataRoute(path, p => callApi(p,new Headers()));
    if (route?.missing) return Response.json({error:'Cluster not found.'},{status:404,headers:{'cache-control':'no-store'}});
    if(route && /\/managed-databases\/?$/.test(path.split('?')[0])){
      if(request.method==='POST')return await provisionPartition(route.path,request,route.target,route.region);
      // Allowance is shared by every region and private backup.
      if(request.method==='GET'){
        const allowance=await callApi(path,request.headers,request);
        return new Response(allowance.body,{status:allowance.status,headers:{'content-type':'application/json','cache-control':'no-store'}});
      }
    }
    const response = route
      ? await sendApi(route.path,request.headers,request,route.target.origin,route.target.key)
      : await callApi(path,request.headers,request);
    if (path === '/api/clusters' && request.method === 'POST' && response.status === 201) {
      await waitForWorkspace(response, request).catch(()=>undefined);
    }
    if (route && (response.headers.get('x-pollybase-api-region') !== route.region || response.status >= 300 && response.status < 400)) {
      await response.body?.cancel();
      throw Error('Regional gateway mismatch');
    }
    const headers = new Headers({'cache-control':'private, no-store','x-content-type-options':'nosniff'});
    for (const name of ['content-type','content-disposition','location','retry-after','etag','x-pollybase-route','x-pollybase-api-region','x-pollybase-request-id','www-authenticate']) {
      const value = response.headers.get(name);
      if (value !== null) headers.set(name,name === 'location' ? developmentLocation(value) : value);
    }
    if (!route) for (const cookie of response.headers.getSetCookie()) headers.append('set-cookie',developmentCookie(cookie));
    return new Response(response.body,{status:response.status,headers});
  } catch {
    return Response.json({error:'Pollybase API unavailable.'},{status:503,headers:{'cache-control':'no-store'}});
  }
}
