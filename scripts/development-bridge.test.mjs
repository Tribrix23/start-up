import test from 'node:test';
import assert from 'node:assert/strict';
import {developmentBridge,developmentCookie,developmentLocation} from '../lib/development-bridge.ts';
import {callApi,relayApi,readApi} from '../lib/server-bridge.ts';

test('localhost bridge validates writes, adapts cookies and is disabled in production',async t=>{
 const previous={...process.env};
 t.after(()=>{for(const k of Object.keys(process.env))if(!(k in previous))delete process.env[k];Object.assign(process.env,previous)});
 Object.assign(process.env,{NODE_ENV:'development',POLLYBASE_ROLE:'frontend',PUBLIC_ORIGIN:'http://localhost:3001',
 POLLYBASE_DEV_REMOTE_ORIGIN:'https://app.example.org',POLLYBASE_API_ORIGIN:'https://api.example.org',POLLYBASE_BRIDGE_KEY:'a'.repeat(64)});
 let calls=0;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  calls++;
  assert.equal(options.headers.get('origin'),'https://app.example.org');
  assert.equal(options.headers.get('x-pollybase-bridge'),'a'.repeat(64));
  assert.equal(url.origin,'https://api.example.org');
  return Response.json({ok:true});
 });
 const request=origin=>new Request('http://localhost:3001/api/test',{method:'POST',headers:{origin,'sec-fetch-site':'same-origin'}});
 const good=request('http://localhost:3001');
 await callApi('/api/test',good.headers,good);
 const bad=request('https://untrusted.example.org');
 assert.throws(()=>callApi('/api/test',bad.headers,bad),/Invalid local/);
 assert.equal(calls,1);
 assert.equal(developmentCookie('session=value; HttpOnly; Secure; Path=/; SameSite=Lax; Domain=app.example.org'),'session=value; HttpOnly; Path=/; SameSite=Lax');
 assert.equal(developmentLocation('https://app.example.org/dashboard?x=1'),'http://localhost:3001/dashboard?x=1');
 assert.equal(developmentLocation('https://github.com/login'),'https://github.com/login');
 process.env.NODE_ENV='production';
 assert.equal(developmentBridge(),undefined);
 assert.equal(developmentCookie('session=value; Secure'),'session=value; Secure');
});

test('login and registration sessions survive localhost redirects, SSR and regional requests', async t=>{
 const previous={...process.env};
 t.after(()=>{for(const k of Object.keys(process.env))if(!(k in previous))delete process.env[k];Object.assign(process.env,previous)});
 const local='http://localhost:3001', api='https://api.example.org', sg='https://sg.example.org';
 Object.assign(process.env,{NODE_ENV:'development',POLLYBASE_ROLE:'frontend',PUBLIC_ORIGIN:local,
   POLLYBASE_DEV_REMOTE_ORIGIN:'https://app.example.org',POLLYBASE_API_ORIGIN:api,POLLYBASE_BRIDGE_KEY:'a'.repeat(64),
   POLLYBASE_REGIONAL_APIS:JSON.stringify({'ap-southeast-1':{origin:sg,key:'b'.repeat(64)}})});
 const {sessionTokenFromHeader}=await import('../lib/auth/session-policy.ts');
 const token='c'.repeat(64), remote='__Host-pollybase_session='+token;
 const workspace='/api/clusters/c35f9f00-1234-8234-9234-123456789abc/databases';
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
   if (['/api/auth/login','/api/auth/email/verify'].includes(url.pathname))
     return Response.json({redirect:'/onboarding'},{headers:{'set-cookie':remote+'; Path=/; Secure; HttpOnly; SameSite=Lax'}});
   assert.equal(opts.headers.get('cookie'),remote);
   if (url.pathname===workspace) {
     assert.equal(url.origin,sg);
     return Response.json({}, {headers:{'x-pollybase-api-region':'ap-southeast-1'}});
   }
   assert.equal(url.pathname,'/api/ssr/session');
   return Response.json({signedIn:true});
 });
 for (const path of ['/api/auth/login','/api/auth/email/verify']) {
   const result=await relayApi(path,new Request(local+path,{method:'POST',headers:{origin:local}}));
   const cookie=result.headers.get('set-cookie');
   assert.equal(cookie,'pollybase_session='+token+'; Path=/; HttpOnly; SameSite=Lax');
   const pair=cookie.split(';')[0];
   assert.equal(sessionTokenFromHeader(pair),token);
   assert.deepEqual(await readApi('/api/ssr/session',new Headers({cookie:pair})),{signedIn:true});
   const response=await relayApi(workspace,new Request(local+workspace,{headers:{cookie:pair}}));
   assert.equal(response.status,200);
 }
 assert.equal(developmentCookie('__Host-pollybase_session=; Secure; Max-Age=0; Path=/'),'pollybase_session=; Max-Age=0; Path=/');
 process.env.NODE_ENV='production';
 assert.equal(developmentCookie(remote+'; Secure'),remote+'; Secure');
});
