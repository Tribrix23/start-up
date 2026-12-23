import {forwardGo} from '@/lib/clusters/proxy';
async function forward(request:Request,{params}:{params:Promise<{id:string;path?:string[]}>}){
 const {id,path=[]}=await params;const uuid=/^[a-f0-9-]{36}$/;
 if(!uuid.test(id)||!(path.length===0||path.length===1&&['inspect','review'].includes(path[0])||path.length===2&&uuid.test(path[0])&&['retry','cancel'].includes(path[1])))return Response.json({error:'Not found'},{status:404});
 return forwardGo(request,`/api/clusters/${id}/operations${path.length?'/'+path.join('/'):''}`);
}
export const GET=forward,POST=forward;
