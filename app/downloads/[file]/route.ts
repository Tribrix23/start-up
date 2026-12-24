import {cliDownload,cliFiles} from '@/lib/cli-downloads';
import {frontend,callApi} from '@/lib/server-bridge';
export const runtime='nodejs';
export async function GET(_request:Request,{params}:{params:Promise<{file:string}>}){
 const {file}=await params;
 if(!cliFiles.has(file))return new Response('Not found',{status:404});
 if(!frontend())return cliDownload(file);
 try{
  const result=await callApi('/api/cli/download/'+encodeURIComponent(file),new Headers());
  const headers=new Headers({'Cache-Control':'public, max-age=0, must-revalidate','X-Content-Type-Options':'nosniff'});
  for(const name of ['Content-Type','Content-Disposition']){const value=result.headers.get(name);if(value)headers.set(name,value)}
  if(!result.ok)headers.set('Cache-Control','no-store');
  return new Response(result.body,{status:result.status,headers});
 }catch{return new Response('CLI downloads are temporarily unavailable.',{status:503,headers:{'Cache-Control':'no-store'}})}
}
