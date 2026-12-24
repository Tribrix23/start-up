import {cliDownload} from '@/lib/cli-downloads';
export const runtime='nodejs';
export async function GET(_request:Request,{params}:{params:Promise<{file:string}>}){
 return cliDownload((await params).file);
}
