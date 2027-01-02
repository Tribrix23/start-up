import { currentUser } from '@/lib/auth/current-user';
import { database } from '@/lib/db';
import { clientAddress } from '@/lib/clusters/client-address';
import { clusterSQLURL, endpointURL } from '@/lib/clusters/endpoint';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return Response.json({error:'Sign in first.'}, {status:401});
  const {id} = await params;
  if (!/^[a-f0-9-]{36}$/.test(id)) return Response.json({error:'Cluster not found.'}, {status:404});
  const result = await database().query('SELECT endpoint_ref, region FROM pollybase_clusters WHERE id=$1 AND user_id=$2', [id,user.id]);
  if (!result.rows[0]) return Response.json({error:'Cluster not found.'}, {status:404});
  try {
    const {endpoint_ref: reference, region} = result.rows[0];
    return Response.json({
      endpoint: endpointURL(reference, request.url),
      reference,
      sqlURL: clusterSQLURL(id, region, clientAddress(request)),
    }, {headers:{'Cache-Control':'private, no-store'}});
  } catch {
    return Response.json({error:'The public gateway address is temporarily unavailable.'},{status:503,headers:{'Cache-Control':'private, no-store'}});
  }
}
