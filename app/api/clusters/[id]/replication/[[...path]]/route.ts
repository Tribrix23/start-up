import {forwardGo} from '@/lib/clusters/proxy';
async function handle(request:Request,{params}:{params:Promise<{id:string;path?:string[]}>}){
 const {id,path=[]}=await params;const uuid=/^[a-f0-9-]{36}$/;
 if(!uuid.test(id)||path.length>2||(path.length===1&&!['inspect','availability'].includes(path[0]))||(path.length===2&&(!uuid.test(path[0])||!['pause','resume','stop','prepare-promotion','promote'].includes(path[1]))))return Response.json({error:'Not found.'},{status:404});
 return forwardGo(request,`/api/clusters/${id}/replication${path.length?'/'+path.join('/'):''}`,true);
}
export {handle as GET,handle as POST};
