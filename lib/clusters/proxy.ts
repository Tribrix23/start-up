import 'server-only';
import { isCrossOriginWrite, isProgrammaticShardToken } from '@/lib/security/headers';
import { isDevAuthBypassEnabled } from '@/lib/auth/dev-bypass';
import { handleDevMockGo } from './dev-mock';
export async function forwardGo(request: Request, path: string, tokenClient = false) {
  const programmaticToken=tokenClient && isProgrammaticShardToken(request);
  if (!programmaticToken && isCrossOriginWrite(request)) return Response.json({ error: 'Forbidden' }, { status: 403 });
  if (isDevAuthBypassEnabled()) return handleDevMockGo(request, path);
  try {
    const response = await fetch(new URL(path, process.env.GO_BACKEND_URL ?? 'http://127.0.0.1:8081'), {
      method: request.method, headers: { 'Content-Type': 'application/json','Idempotency-Key':request.headers.get('idempotency-key')??'', 'If-Match':request.headers.get('if-match')??'', 'X-Pollybase-Proxy':'1','X-Pollybase-Client-IP':process.env.VERCEL==='1'?(request.headers.get('x-vercel-forwarded-for')??''):'', 'Authorization':request.headers.get('authorization')??'', 'Cookie': request.headers.get('cookie') ?? '', 'Origin': new URL(request.url).origin },
      body: ['GET','HEAD'].includes(request.method) ? undefined : request.body, duplex: 'half', cache: 'no-store', signal: AbortSignal.timeout(20000),
    } as RequestInit);
    return new Response(response.body, { status: response.status, headers: { 'Content-Type':'application/json', 'Cache-Control':'no-store', ...(response.headers.get('etag')?{'ETag':response.headers.get('etag')!}:{}) } });
  } catch { return Response.json({error:'The Go cluster service is unavailable. Please try again shortly.'},{status:503}); }
}
