import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function load(file,imports,globals={}){
 const cjsModule={exports:{}};
 const source=ts.transpileModule(fs.readFileSync(new URL(file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(source,{module:cjsModule,exports:cjsModule.exports,require:name=>{if(name in imports)return imports[name];throw Error('Unexpected import '+name)},Request,Response,Headers,URL,AbortSignal,...globals},{filename:file});
 return cjsModule.exports;
}

test('groups proxy preserves readiness, policy and node queries through the real Go forwarding function',async()=>{
 const calls=[];
 const {forwardGo}=load('../lib/clusters/proxy.ts',{
  '../server-bridge':{trustedFrontend:()=>false},'server-only':{},'./backend.mjs':{backendURL:path=>new URL(path,'http://127.0.0.1:18081')},
  './client-address':{clientAddress:()=>''},'@/lib/security/headers':{isProgrammaticShardToken:()=>false,isCrossOriginWrite:()=>false}
 },{process:{env:{PUBLIC_ORIGIN:'https://app.example.com'}},fetch:async(url,options)=>{
  const target=new URL(url);calls.push({target,options});
  const data=target.searchParams.get('readiness')==='1'?{ready:true,checks:[{id:'control',ready:true}]}:{groups:[]};
  return Response.json(data);
 }});
 const route=load('../app/api/clusters/[id]/sharding/groups/route.ts',{'@/lib/clusters/proxy':{forwardGo}});
 const id='11111111-1111-4111-8111-111111111111';
 const policy='22222222-2222-4222-8222-222222222222';
 const nodes='33333333-3333-4333-8333-333333333333,44444444-4444-4444-8444-444444444444';
 const query=new URLSearchParams({readiness:'1',policyId:policy,nodes});
 const response=await route.GET(new Request(`https://app.example.com/api/clusters/${id}/sharding/groups?${query}`),{params:Promise.resolve({id})});
 assert.equal(response.status,200);assert.equal((await response.json()).ready,true);
 assert.equal(calls[0].target.pathname,`/api/clusters/${id}/sharding/groups`);
 assert.equal(calls[0].target.searchParams.get('policyId'),policy);
 assert.equal(calls[0].target.searchParams.get('nodes'),nodes);
 const list=await route.GET(new Request(`https://app.example.com/api/clusters/${id}/sharding/groups`),{params:Promise.resolve({id})});
 assert.deepEqual(await list.json(),{groups:[]});assert.equal(calls[1].target.search,'');
 await route.POST(new Request(`https://app.example.com/api/clusters/${id}/sharding/groups`,{method:'POST',body:'{}'}),{params:Promise.resolve({id})});
 assert.equal(calls[2].options.method,'POST');
 const invalid=await route.GET(new Request('https://app.example.com/api/clusters/invalid/sharding/groups?'+query),{params:Promise.resolve({id:'invalid'})});
 assert.equal(invalid.status,404);assert.equal(calls.length,3);
});

test('backup export preserves request correlation and omits absent idempotency keys',async()=>{
 const calls=[];
 const {forwardGo}=load('../lib/clusters/proxy.ts',{
  '../server-bridge':{trustedFrontend:()=>false},'server-only':{},'./backend.mjs':{backendURL:path=>new URL(path,'http://127.0.0.1:18081')},
  './client-address':{clientAddress:()=>''},'@/lib/security/headers':{isProgrammaticShardToken:()=>false,isCrossOriginWrite:()=>false}
 },{process:{env:{}},fetch:async(url,options)=>{
  calls.push({url,options});
  return Response.json({sql:'COMMIT;\n'},{headers:{'X-Pollybase-Request-ID':'trace-1'}});
 }});
 const route=load('../app/api/clusters/[id]/backups/[[...path]]/route.ts',{'@/lib/clusters/proxy':{forwardGo}});
 const id='aaaaaaaa-1111-4222-8333-aaaaaaaaaaaa',job='bbbbbbbb-1111-4222-8333-bbbbbbbbbbbb';
 const path='/api/clusters/'+id+'/backups/'+job+'/export';
 const request=new Request('https://app.example.com'+path,{method:'POST',body:'{}'});
 const result=await route.POST(request,{params:Promise.resolve({id,path:[job,'export']})});
 assert.equal(calls[0].url.pathname,path);
 assert.equal(calls[0].options.method,'POST');
 assert.equal(new Headers(calls[0].options.headers).has('idempotency-key'),false);
 assert.equal(result.headers.get('x-pollybase-request-id'),'trace-1');
 assert.equal(result.headers.get('cache-control'),'no-store');
 assert.equal((await result.json()).sql,'COMMIT;\n');
});
