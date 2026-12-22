import {forwardGo} from '@/lib/clusters/proxy';
async function forward(request:Request,{params}:{params:Promise<{id:string;path:string[]}>}) {
 const {id,path}=await params;if(!/^[a-f0-9-]{36}$/.test(id)||path.length!==1||!['check','jobs','reconcile'].includes(path[0]))return Response.json({error:'Not found'},{status:404});
 return forwardGo(request,`/api/clusters/${id}/sql-sharding/${path[0]}`);
}
export const GET=forward,POST=forward;
