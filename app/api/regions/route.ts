import {forwardGo} from '@/lib/clusters/proxy';
export function GET(request:Request){return forwardGo(request,'/api/regions');}
