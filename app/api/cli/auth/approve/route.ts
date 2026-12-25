import {forwardGo} from '@/lib/clusters/proxy';
export const runtime='nodejs';
export function POST(request:Request){return forwardGo(request,'/api/cli/auth/approve');}
