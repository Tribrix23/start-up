import { database } from '@/lib/db';
import { endpointHostReference, endpointReferencePattern } from '@/lib/clusters/endpoint';
import { forwardGo } from '@/lib/clusters/proxy';

async function handle(request: Request, {params}: {params:Promise<{reference:string;path?:string[]}>}) {
  const {reference,path=[]} = await params;
  const hostReference = endpointHostReference(request.headers.get('host') ?? '');
  if (!endpointReferencePattern.test(reference) || (hostReference && reference !== hostReference)) return Response.json({error:'Endpoint not found.'},{status:404});
  if (!/^Bearer pb_(dev|prod|pat)_[a-f0-9]+$/.test(request.headers.get('authorization') ?? '')) return Response.json({error:'A cluster API key is required.'},{status:401});
  if (path.some(segment => !/^[a-zA-Z0-9_-]{1,100}$/.test(segment)) || path.length > 5) return Response.json({error:'Endpoint not found.'},{status:404});
  const result=await database().query('SELECT id FROM pollybase_clusters WHERE endpoint_ref=$1',[reference]);
  if (!result.rows[0]) return Response.json({error:'Endpoint not found.'},{status:404});
  // Forward only explicit API paths. No sessions, arbitrary destinations or application routes.
  const headers=new Headers(request.headers);headers.delete('cookie');
  const forwarded=new Request(request,{headers});
  return forwardGo(forwarded, `/api/clusters/${result.rows[0].id}/gateway${path.length?'/'+path.join('/'):''}${new URL(request.url).search}`,true);
}
export {handle as GET, handle as POST, handle as PUT, handle as DELETE};
