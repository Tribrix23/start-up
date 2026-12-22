import {forwardGo} from '@/lib/clusters/proxy';
async function forward(request:Request,{params}:{params:Promise<{id:string}>}) {
 const {id}=await params;if(!/^[a-f0-9-]{36}$/.test(id))return Response.json({error:'Not found'},{status:404});
 return forwardGo(request,`/api/clusters/${id}/sql-sharding${new URL(request.url).search}`);
}
export const GET=forward;
