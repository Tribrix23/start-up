import { trustedFrontend } from '@/lib/server-bridge';
import { database } from '@/lib/db';

export async function GET(request: Request) {
  const headers = {'Cache-Control':'private, no-store'};
  if (!trustedFrontend(request.headers) || request.headers.get('x-pollybase-render') !== '1')
    return new Response(null, {status:403,headers});
  const ref = new URL(request.url).searchParams.get('ref') ?? '';
  const endpoint = /^pb-[a-f0-9]{32}$/.test(ref);
  if (!endpoint && !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(ref))
    return new Response(null,{status:404,headers});
  const lookup = {
    text: endpoint
      ? 'SELECT id,region FROM pollybase_clusters WHERE endpoint_ref=$1'
      : 'SELECT id,region FROM pollybase_clusters WHERE id=$1',
    values:[ref], query_timeout:3000,
  };
  const result = await database().query(lookup);
  if (!result.rows.length) return new Response(null,{status:404,headers});
  return Response.json(result.rows[0], {headers});
}
