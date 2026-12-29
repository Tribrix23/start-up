import test from 'node:test';
import assert from 'node:assert/strict';
import {developmentBridge,developmentCookie,developmentLocation} from '../lib/development-bridge.ts';
import {callApi} from '../lib/server-bridge.ts';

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
