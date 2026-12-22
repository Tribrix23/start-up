import { forwardGo } from '@/lib/clusters/proxy';
async function forward(request:Request,{params}:{params:Promise<{id:string;path:string[]}>}) {
 const {id,path}=await params;const uuid=/^[a-f0-9-]{36}$/;
 if(!uuid.test(id)||!uuid.test(path[0])||path.length>3||!['members','records','import','query','placement','table'].includes(path[1])||(['members','query','placement','table'].includes(path[1])&&path.length!==2)||(path[1]==='import'&&!(path.length===2||path.length===3&&path[2]==='cutover'))||(path[1]==='table'&&!(path.length===2||path.length===3&&path[2]==='retry'))||(path.length===3&&(!path[2]||path[2].length>256)))return Response.json({error:'Not found'},{status:404});
 return forwardGo(request,`/api/clusters/${id}/sharding/${path.map(encodeURIComponent).join('/')}${new URL(request.url).search}`,true);
}
export const GET=forward,POST=forward,PUT=forward,DELETE=forward;
