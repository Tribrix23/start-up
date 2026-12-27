import {forwardGo} from '@/lib/clusters/proxy';
async function forward(request:Request,{params}:{params:Promise<{id:string;path?:string[]}>}){
 const {id,path=[]}=await params;const uuid=/^[a-f0-9-]{36}$/;
 if(!uuid.test(id)||!(path.length===0||path.length===2&&uuid.test(path[0])&&['restore','retry','delete','export'].includes(path[1])))return Response.json({error:'Not found'},{status:404});
 return forwardGo(request,`/api/clusters/${id}/backups${path.length?'/'+path.join('/'):''}`);
}
export const GET=forward,POST=forward;
