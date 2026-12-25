import {forwardGo} from '@/lib/clusters/proxy';

export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if(!/^[a-f0-9-]{36}$/.test(id))return Response.json({error:'Not found'},{status:404});
 const incoming=new URL(request.url).searchParams,query=new URLSearchParams();
 for(const name of ['from','to','q','levels','sources','method','status','limit','beforeAt','beforeId']){
  const value=incoming.get(name);if(value!==null)query.set(name,value);
 }
 return forwardGo(request,`/api/clusters/${id}/logs?${query}`);
}
