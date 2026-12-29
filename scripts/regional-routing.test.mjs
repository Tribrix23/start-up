import test from 'node:test';
import assert from 'node:assert/strict';
import { relayApi } from '../lib/server-bridge.ts';
import { dataTarget } from '../lib/regional-routing.ts';
const central = 'https://tokyo.example.org', local = 'https://singapore.example.org';
const region = 'ap-southeast-1', key='e'.repeat(64);
const id='12345678-1234-1234-1234-123456789abc';
const ref='pb-'+'c'.repeat(32);
const canonical='/api/clusters/'+id;
test.beforeEach(()=>{
 Object.assign(process.env,{POLLYBASE_ROLE:'frontend',PUBLIC_ORIGIN:'https://app.example.org',
   POLLYBASE_API_ORIGIN:central, POLLYBASE_BRIDGE_KEY:'f'.repeat(64),VERCEL:'1',
   POLLYBASE_REGIONAL_APIS:JSON.stringify({[region]:{origin:local,key}})});
});
function request(path) {
 return new Request('https://app.example.org'+path,{method:'POST',headers:{authorization:'Bearer pb_dev_'+'a'.repeat(64),
   'content-type':'application/json','x-vercel-forwarded-for':'192.0.2.1','x-pollybase-bridge':'forged'},
   body:'{"query":"local only"}'});
}
test('cold Singapore SDK and session requests never call Tokyo, even when directory is down',async t=>{
 const routed='c35f9f00-1234-8234-9234-123456789abc';
 const path='/api/gateway/pb-'+routed.replaceAll('-','')+'/v1/query';
 const seen=[];
 t.mock.method(globalThis,'fetch',async(url,o)=>{
   seen.push(url.origin);
   assert.equal(url.origin,local);
   assert.equal(o.headers.get('x-pollybase-bridge'),key);
   assert.ok(url.pathname.startsWith('/api/clusters/'));
   return Response.json({ok:true},{headers:{'x-pollybase-api-region':region}});
 });
 for (const p of [path,'/api/clusters/'+routed+'/databases/'+id+'/explore','/api/clusters/'+routed+'/gateway/v1/query']){
   assert.equal((await relayApi(p,request(p))).status,200);
 }
 assert.equal((await relayApi('/api/clusters/'+routed+'/managed-databases/'+id+'/records',request(path))).status,200);
 delete process.env.POLLYBASE_REGIONAL_APIS;
 assert.equal((await relayApi(path,request(path))).status,503);
 assert.deepEqual(seen,[local,local,local,local]);
});
test('only data requests are eligible',()=>{
 for(const path of ['/settings','/keys','/databases','/managed-databases','/lifecycle','/backups','/cron','/sharding/groups'])
   assert.equal(dataTarget(canonical+path),undefined);
 for(const path of ['/databases/'+id+'/explore?insert=1','/managed-databases/'+id+'/records/x','/sharding/'+id+'/query'])
   assert.equal(dataTarget(canonical+path),id);
});
test('first SDK request sends only reference to control and reuses placement on next call',async t=>{
 const path='/api/gateway/'+ref+'/v1/query?filter=private';
 const seen=[];
 t.mock.method(globalThis,'fetch',async(url,o)=>{
   seen.push(url.origin);
   if(url.origin===central) {
     assert.equal(url.pathname+url.search,'/api/ssr/data-route?ref='+ref);
     assert.equal(o.method,'GET'); assert.equal(o.body,undefined);
     assert.equal(o.headers.has('authorization'),false);
     assert.equal(o.headers.has('cookie'),false);
     return Response.json({id,region});
   }
   assert.equal(url.href,local+canonical+'/gateway/v1/query?filter=private');
   assert.equal(o.headers.get('x-pollybase-bridge'),key);
   assert.equal(o.headers.get('x-pollybase-visitor'),'192.0.2.1');
   assert.equal(await new Response(o.body).text(),'{"query":"local only"}');
   return Response.json({ok:true},{headers:{'x-pollybase-api-region':region,'set-cookie':'bad=1'}});
 });
 for(let i=0;i<2;i++){
   const res=await relayApi(path,request(path));
   assert.equal(res.status,200); assert.equal(res.headers.get('x-pollybase-api-region'),region);
   assert.equal(res.headers.get('set-cookie'),null);
 }
 assert.deepEqual(seen,[central,local,local]);
});
test('regional outages and wrong region responses never replay through Tokyo',async t=>{
 const path=canonical+'/databases/'+id+'/explore';
 const data=[];
 t.mock.method(globalThis,'fetch',async(url,o)=>{
  if(!o.body) return Response.json({id,region});
  data.push(url.origin);
  if(data.length===1) throw Error('connection failed');
  return Response.json({ok:true},{headers:{'x-pollybase-api-region':'ap-northeast-1'}});
 });
 for(let i=0;i<2;i++) assert.equal((await relayApi(path,request(path))).status,503);
 assert.deepEqual(data,[local,local]);
});
test('reject untrusted targets and misconfigured keys before sending any data',async t=>{
 t.mock.method(globalThis,'fetch',()=>assert.fail('no fetch expected'));
 for(const config of [{origin:'http://localhost',key},{origin:central,key},{origin:local,key:'f'.repeat(64)}]){
  process.env.POLLYBASE_REGIONAL_APIS=JSON.stringify({[region]:config});
  const path='/api/gateway/'+ref+'/v1/query';
  assert.equal((await relayApi(path,request(path))).status,503);
 }
});

test('full regional workspace routes use a verified local origin and keep accounts central',async t=>{
 const migrated='c35f9f00-1234-8234-9234-123456789abc';
 const root='/api/clusters/'+migrated;
 const seen=[];
 t.mock.method(globalThis,'fetch',async(url,o)=>{
   seen.push(url.origin);
   assert.equal(o.headers.get('x-pollybase-bridge'),url.origin===local?key:'f'.repeat(64));
   return Response.json({ok:true},{headers:{'x-pollybase-api-region':region}});
 });
 for(const suffix of ['/databases','/topology?includeLocks=1','/sharding/groups','/sharding/sources','/replication','/backups','/operations','/sql-sharding','/databases/'+id+'/explore','/keys','/settings']){
   const path=root+suffix;
   assert.equal((await relayApi(path,request(path))).status,200);
 }
 assert.deepEqual(seen,[local,local,local,local,local,local,local,local,local,central,central]);
 delete process.env.POLLYBASE_REGIONAL_APIS;
 assert.equal((await relayApi(root+'/topology',request(root))).status,503);
 assert.equal(seen.length,11);
});

test('migrated partition uses one quota reservation and retries only regional provisioning',async t=>{
 const cid='c35f9f00-1234-8234-9234-123456789abc';
 const path='/api/clusters/'+cid+'/managed-databases';
 const seen=[];
 const headers={'x-pollybase-api-region':region};
 t.mock.method(globalThis,'fetch',async(url,o)=>{
  seen.push([url.origin,o.method]);
  if(url.origin===central){
   assert.equal(o.headers.has('x-pollybase-reservation'),false);
   return Response.json(o.method==='POST'?{id,state:'ready'}:{region,databases:[{id,name:'third',capacityBytes:612000000,state:'ready'}]});
  }
  if(o.method==='GET')return Response.json({region,configured:true},{headers});
  assert.equal(o.headers.get('x-pollybase-reservation'),id);
  assert.deepEqual(await new Response(o.body).json(),{name:'third',capacityBytes:612000000});
  if(seen.length===4)throw Error('lost response');
  return Response.json({id,state:'provisioning'},{headers});
 });
 const req=request(path);
 req.headers.set('x-pollybase-reservation','forged');
 const res=await relayApi(path,req);
 assert.equal(res.status,200);
 assert.deepEqual(seen,[[local,'GET'],[central,'POST'],[central,'GET'],[local,'POST'],[local,'POST']]);
});
test('unavailable regional inventory cannot reserve quota',async t=>{
 const cid='c35f9f00-1234-8234-9234-123456789abc';
 const path='/api/clusters/'+cid+'/managed-databases';
 const seen=[];
 t.mock.method(globalThis,'fetch',async(url,o)=>{
  seen.push([url.origin,o.method]);
  return new Response(null,{status:503});
 });
 assert.equal((await relayApi(path,request(path))).status,503);
 assert.deepEqual(seen,[[local,'GET']]);
});

test('account quota refusal never writes to Singapore',async t=>{
 const cid='c35f9f00-1234-8234-9234-123456789abc';
 const path='/api/clusters/'+cid+'/managed-databases';
 const seen=[];
 t.mock.method(globalThis,'fetch',async(url,o)=>{
  seen.push([url.origin,o.method]);
  return url.origin===local
    ? Response.json({region,configured:true},{headers:{'x-pollybase-api-region':region}})
    : Response.json({error:'Quota reached'},{status:409});
 });
 const response=await relayApi(path,request(path));
 assert.equal(response.status,409);
 assert.deepEqual(seen,[[local,'GET'],[central,'POST']]);
});
test('Tokyo creation stays on the existing API and ignores spoofed reservation headers',async t=>{
 const tokyo='aaaaaaaa-1234-4234-9234-123456789abc';
 const path='/api/clusters/'+tokyo+'/managed-databases';
 const seen=[];
 t.mock.method(globalThis,'fetch',async(url,o)=>{
  if(url.pathname==='/api/ssr/data-route')return Response.json({id:tokyo,region:'ap-northeast-1'});
  seen.push([url.origin,o.method,o.headers.has('x-pollybase-reservation')]);
  return Response.json({state:'provisioning'},{status:201});
 });
 const req=request(path);
 req.headers.set('x-pollybase-reservation',id);
 assert.equal((await relayApi(path,req)).status,201);
 assert.deepEqual(seen,[[central,'POST',false]]);
});
test('regional readiness requires the correct isolated database',async()=>{
 const {partitionState}=await import('../lib/clusters/partition-state.ts');
 const db={region,id,adapter:'pollybase',pollydbIsolation:'ready'};
 for(const [delta,state] of [[{},'ready'],[{region:'ap-northeast-1'},'failed'],[{id:'other'},'pending'],[{pollydbIsolation:'queued'},'pending'],[{pollydbIsolation:'shared'},'pending'],[{pollydbIsolation:'failed'},'failed']]){
  assert.equal(partitionState([{...db,...delta}],id,region,true),state);
 }
});

test('legacy regional workspace uses directory placement without a cluster allowlist',async t=>{
 const cid='dddddddd-1234-4234-9234-123456789abc';
 const path='/api/clusters/'+cid+'/topology';
 const seen=[];
 t.mock.method(globalThis,'fetch',async(url,o)=>{
   seen.push(url.origin);
   if(url.origin===central){
     assert.equal(o.method,'GET');
     assert.equal(o.headers.has('authorization'),false);
     return Response.json({id:cid,region});
   }
   return Response.json({ok:true},{headers:{'x-pollybase-api-region':region}});
 });
 assert.equal((await relayApi(path,request(path))).status,200);
 assert.deepEqual(seen,[central,local]);
});

test('new Singapore workspace waits for permission sync without repeating creation',async t=>{
 const cid='c35f9f00-0000-8000-8000-000000000001';
 const seen=[];
 t.mock.method(globalThis,'fetch',async(url,o)=>{
   seen.push([url.origin,o.method]);
   if (url.origin===central) return Response.json({cluster:{id:cid,region}},{status:201});
   assert.equal(url.pathname,'/api/clusters/'+cid+'/managed-databases');
   return Response.json({}, {status:seen.length===2?404:200,headers:{'x-pollybase-api-region':region}});
 });
 const res=await relayApi('/api/clusters',request('/api/clusters'));
 assert.equal(res.status,201);
 assert.equal((await res.json()).cluster.id,cid);
 assert.deepEqual(seen,[[central,'POST'],[local,'GET'],[local,'GET']]);
});
