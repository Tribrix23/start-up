import {cookies} from "next/headers";
import {sessionCookie,sessionCookieOptions} from "@/lib/auth/sessions";
import {forwardGo} from '@/lib/clusters/proxy';
async function forward(request:Request,{params}:{params:Promise<{path:string[]}>}){const {path}=await params;const route=path.join('/');if(!['activity','notifications','billing','billing/payment-setup','profile','preferences','sessions/revoke','sessions/signout'].includes(route))return Response.json({error:'Not found'},{status:404});const response=await forwardGo(request,`/api/account/${route}${route==='activity'?new URL(request.url).search:''}`);if(route==='sessions/signout'&&response.ok){const data=await response.clone().json();if(data.signedOutCurrent)(await cookies()).set(sessionCookie,'',{...sessionCookieOptions,maxAge:0});}return response;}
export const GET=forward,PATCH=forward,PUT=forward,POST=forward;
