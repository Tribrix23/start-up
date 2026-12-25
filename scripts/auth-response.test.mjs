import assert from 'node:assert/strict';
import test from 'node:test';
import { readAuthResponse } from '../lib/auth/client-response.ts';
import { isCrossOriginWrite, requestRejection } from '../lib/security/headers.ts';

test('authentication handles text or HTML rejections without leaking parser errors or bodies', async () => {
  await assert.rejects(readAuthResponse(new Response('Forbidden',{status:403}),'Fallback'),{message:'Your sign-in request was blocked. Refresh this page and try again.'});
  await assert.rejects(readAuthResponse(new Response('<html>upstream internal detail</html>',{status:502}),'Fallback'),{message:'Sign-in is temporarily unavailable. Please try again shortly.'});
  await assert.rejects(readAuthResponse(new Response(''), 'Invalid sign-in response.'),{message:'Invalid sign-in response.'});
  await assert.rejects(readAuthResponse(Response.json([]),'Fallback'),{message:'Fallback'});
});

test('structured auth errors, retries, redirects, and MFA fields retain validated types', async () => {
  assert.deepEqual(await readAuthResponse(Response.json({error:'Incorrect code.',retryAfter:60},{status:429}),'Fallback'),{error:'Incorrect code.',retryAfter:60});
  assert.deepEqual(await readAuthResponse(Response.json({error:'Forbidden'},{status:403}),'Fallback'),{error:'Your sign-in request was blocked. Refresh this page and try again.'});
  assert.deepEqual(await readAuthResponse(Response.json({mfaRequired:true,emailSent:false,emailEnabled:true,redirect:'/dashboard/test',url:42,retryAfter:'60'}),'Fallback'),{redirect:'/dashboard/test',mfaRequired:true,emailSent:false,emailEnabled:true});
});

test('API rejections are JSON and remain uncached while page rejections remain text', async () => {
  const api = requestRejection(new Request('https://example.com/api/auth/google'),403);
  assert.equal(api.status,403); assert.match(api.headers.get('content-type'),/application\/json/);
  assert.equal(api.headers.get('cache-control'),'no-store'); assert.deepEqual(await api.json(),{error:'Forbidden'});
  const page=requestRejection(new Request('https://example.com/dashboard'),403);
  assert.equal(await page.text(),'Forbidden');
});

test('the configured origin remains an exact boundary, including in production', () => {
  const previous=process.env.PUBLIC_ORIGIN;
  try {
    process.env.PUBLIC_ORIGIN='https://pollybase.vercel.app';
    const request=origin=>new Request('http://127.0.0.1:3000/api/auth/google',{method:'POST',headers:{origin}});
    assert.equal(isCrossOriginWrite(request('https://pollybase.vercel.app')),false);
    assert.equal(isCrossOriginWrite(request('http://localhost:3000')),true);
    assert.equal(isCrossOriginWrite(request('https://evil.example')),true);
    process.env.PUBLIC_ORIGIN='http://localhost:3000';
    assert.equal(isCrossOriginWrite(request('http://localhost:3000')),false);
    assert.equal(isCrossOriginWrite(request('http://localhost:3001')),true);
  } finally { if(previous===undefined)delete process.env.PUBLIC_ORIGIN;else process.env.PUBLIC_ORIGIN=previous; }
});
