import { forwardGo } from '@/lib/clusters/proxy';
export const runtime='nodejs';
export function GET(request:Request){return forwardGo(request,'/api/clusters');}
export function POST(request:Request){return forwardGo(request,'/api/clusters');}
