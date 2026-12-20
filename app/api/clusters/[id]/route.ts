import { forwardGo } from '@/lib/clusters/proxy';
export const runtime='nodejs';
export async function DELETE(request:Request,{params}:{params:Promise<{id:string}>}){const {id}=await params;if(!/^[a-f0-9-]{36}$/.test(id))return Response.json({error:'Cluster not found.'},{status:404});return forwardGo(request,`/api/clusters/${id}`);}
