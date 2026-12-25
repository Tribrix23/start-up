import test from 'node:test';
import assert from 'node:assert/strict';
import {callApi,relayApi,trustedFrontend,visitor} from '../lib/server-bridge.ts';

const key='a'.repeat(64);
test.beforeEach(()=>{
  Object.assign(process.env,{POLLYBASE_ROLE:'frontend',POLLYBASE_BRIDGE_KEY:key,
    PUBLIC_ORIGIN:'https://app.example.org',POLLYBASE_API_ORIGIN:'https://api.example.org',VERCEL:'1'});
});

test('API relay preserves request body, redirects and separate cookies',async t=>{
  const req=new Request('https://app.example.org/api/auth/login',{method:'POST',body:'{}',
    headers:{'x-vercel-forwarded-for':'192.0.2.1','x-pollybase-visitor':'192.0.2.2',
      'x-pollybase-render':'1','x-forwarded-for':'192.0.2.3','x-pollybase-bridge':'other',
      cookie:'session=example',origin:process.env.PUBLIC_ORIGIN}});
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url.href,'https://api.example.org/api/auth/login?q=1');
    assert.equal(options.redirect,'manual');
    assert.equal(options.headers.get('cookie'),'session=example');
    assert.equal(options.headers.get('origin'),process.env.PUBLIC_ORIGIN);
    assert.equal(options.headers.get('x-forwarded-for'),null);
    assert.equal(options.headers.get('x-pollybase-render'),null);
    assert.equal(await new Response(options.body).text(),'{}');
    process.env.POLLYBASE_ROLE='api';
    assert.equal(visitor(options.headers),'192.0.2.1');
    assert.equal(trustedFrontend(req.headers),false);
    const headers=new Headers({location:'/dashboard'});
    headers.append('set-cookie','a=1; HttpOnly');
    headers.append('set-cookie','b=2; Secure');
    return new Response(null,{status:303,headers});
  });
  const res=await relayApi('/api/auth/login?q=1',req);
  assert.equal(res.status,303);
  assert.equal(res.headers.get('location'),'/dashboard');
  assert.equal(res.headers.getSetCookie().length,2);
  assert.match(res.headers.get('cache-control'),/no-store/);
});

test('misconfiguration and invalid destinations fail before fetching',()=>{
  for(const path of ['//elsewhere.example/api/login','/api/../dashboard','/']) {
    assert.throws(()=>callApi(path,new Headers()));
  }
  process.env.POLLYBASE_BRIDGE_KEY='';
  assert.throws(()=>callApi('/api/health',new Headers()));
  process.env.POLLYBASE_BRIDGE_KEY=key;
  process.env.POLLYBASE_API_ORIGIN='http://api.example.org';
  assert.throws(()=>callApi('/api/health',new Headers()));
});
