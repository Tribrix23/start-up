import {forwardGo} from '@/lib/clusters/proxy';
async function handle(request:Request,{params}:{params:Promise<{id:string;path?:string[]}>}){
 const {id,path=[]}=await params;const uuid=/^[a-f0-9-]{36}$/;
 if(!uuid.test(id)||path.length>3||(path.length>0&&!uuid.test(path[0]))||(path.length>1&&path[1]!=='records')||(path.length>2&&!/^[a-zA-Z0-9_-]{1,200}$/.test(path[2])))return Response.json({error:'Not found.'},{status:404});
 return forwardGo(request,`/api/clusters/${id}/managed-databases${path.length?'/'+path.map(encodeURIComponent).join('/'):''}${new URL(request.url).search}`);
}
export {handle as GET,handle as POST,handle as PUT,handle as DELETE};
