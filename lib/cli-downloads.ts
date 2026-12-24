import 'server-only';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

export const cliFiles=new Set(['SHA256SUMS','pollybase-windows-amd64.exe','pollybase-linux-amd64','pollybase-macos-arm64','pollybase-macos-amd64']);
export async function cliDownload(file:string){
 if(!cliFiles.has(file))return new Response('Not found',{status:404});
 try{
  const bytes=await readFile(join(process.cwd(),'public','downloads',file));
  return new Response(new Uint8Array(bytes),{headers:{'Content-Type':file==='SHA256SUMS'?'text/plain; charset=utf-8':'application/octet-stream','Content-Disposition':`attachment; filename="${file}"`,'Cache-Control':'public, max-age=0, must-revalidate','X-Content-Type-Options':'nosniff'}});
 }catch{return new Response('CLI download is unavailable. Rebuild and deploy the CLI assets.',{status:503,headers:{'Cache-Control':'no-store'}})}
}
