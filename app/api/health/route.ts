import { backendURL } from '@/lib/clusters/backend.mjs';
import { database } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const headers = {'Cache-Control':'no-store'};
  const probe = {text:'SELECT 1',query_timeout:3000};
  try {
    const [go] = await Promise.all([
      fetch(backendURL('/healthz'), {signal:AbortSignal.timeout(3000),redirect:'error',cache:'no-store'}),
      database().query(probe),
    ]);
    if (go.ok && (await go.json()).ok === true) return Response.json({ok:true},{headers});
  } catch {
    // Health checks are public. Keep connection details private.
  }
  return Response.json({ok:false},{status:503,headers});
}
