import {forwardGo} from "@/lib/clusters/proxy";

export async function GET(request:Request,{params}:{params:Promise<{id:string;databaseId:string}>}){
  const {id,databaseId}=await params;
  const uuid=/^[a-f0-9-]{36}$/;
  if(!uuid.test(id)||!uuid.test(databaseId))return new Response(null,{status:404});
  const search=new URL(request.url).searchParams;
  return forwardGo(request,"/api/clusters/"+id+"/databases/"+databaseId+"/changes?"+search);
}
