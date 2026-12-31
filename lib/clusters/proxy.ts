import {trustedFrontend} from '../server-bridge';
import 'server-only';
import { backendURL } from './backend.mjs';
import {clientAddress} from './client-address';
import { isCrossOriginWrite, isProgrammaticShardToken } from '@/lib/security/headers';
export async function forwardGo(request: Request, path: string, tokenClient = false) {
  // Subdomain rewrites retain the public /v1 URL. Validate the explicit backend
  // gateway path while retaining the original credential/origin restrictions.
  const programmaticToken=tokenClient && isProgrammaticShardToken(new Request(new URL(path, request.url), {headers:request.headers}));
  if (!programmaticToken && isCrossOriginWrite(request)) return Response.json({ error: 'Forbidden' }, { status: 403 });
  const reservation=request.headers.get('x-pollybase-reservation');
  const approved=reservation && request.method==='POST' && /^\/api\/clusters\/[a-f0-9-]{36}\/managed-databases$/.test(path) && trustedFrontend(request.headers);
  const stream=request.method==='GET'&&/^\/api\/clusters\/[a-f0-9-]{36}\/databases\/[a-f0-9-]{36}\/changes\?/.test(path);
  const columnChange=request.method==='PATCH'&&/^\/api\/clusters\/[^/]+\/databases\/[^/]+\/explore$/.test(path);
  const policyRelease=['POST','DELETE'].includes(request.method)&&/^\/api\/clusters\/[^/]+\/topology\/policies\/[^/]+$/.test(path);
  try {
    const response = await fetch(backendURL(path), {
      redirect: 'error',
      method: request.method, headers: { 'Content-Type': 'application/json',...(approved?{'X-Pollybase-Reservation':reservation}:{}),...(request.headers.has('idempotency-key')?{'Idempotency-Key':request.headers.get('idempotency-key')!}:{}), 'If-Match':request.headers.get('if-match')??'', 'X-Pollybase-Proxy':'1','X-Pollybase-Client-IP':clientAddress(request), 'Authorization':request.headers.get('authorization')??'', 'Cookie': request.headers.get('cookie') ?? '', 'Origin': process.env.PUBLIC_ORIGIN || new URL(request.url).origin },
      body: ['GET','HEAD'].includes(request.method) ? undefined : request.body, duplex: 'half', cache: 'no-store', signal: stream?AbortSignal.any([request.signal,AbortSignal.timeout(75000)]):AbortSignal.timeout(columnChange||policyRelease?80000:20000),
    } as RequestInit);
    if(stream && response.ok && response.headers.get("content-type")?.startsWith("text/event-stream")){
      return new Response(response.body,{headers:{"Content-Type":"text/event-stream","Cache-Control":"private, no-store, no-transform","X-Accel-Buffering":"no"}});
    }
    return new Response(response.body, { status: response.status, headers: { 'Content-Type':'application/json', 'Cache-Control':'no-store', ...(response.headers.get('x-pollybase-route')?{'X-Pollybase-Route':response.headers.get('x-pollybase-route')!}:{}), ...(response.headers.get('retry-after')?{'Retry-After':response.headers.get('retry-after')!}:{}), ...(response.headers.get('x-pollybase-request-id')?{'X-Pollybase-Request-ID':response.headers.get('x-pollybase-request-id')!}:{}), ...(response.headers.get('etag')?{'ETag':response.headers.get('etag')!}:{}) } });
  } catch { return Response.json({error:'The Go cluster service is unavailable. Please try again shortly.'},{status:503}); }
}
