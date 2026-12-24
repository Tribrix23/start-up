import {endpointHostReference} from "@/lib/clusters/endpoint";
import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isCrossOriginWrite, securityHeaders } from "@/lib/security/headers";

import {findSession} from "@/lib/auth/sessions";
import {sessionTokenFromHeader,sessionCookie,sessionCookieOptions} from "@/lib/auth/session-policy";
import {dashboardLoginURL} from "@/lib/auth/navigation";

export async function proxy(request: NextRequest) {
  const nonce = randomBytes(24).toString("base64");
  const headers = securityHeaders(nonce, process.env.NODE_ENV === "development");
  const forwarded = new Headers(request.headers);
  // Replace untrusted incoming values with this request's generated policy.
  forwarded.set("x-nonce", nonce);
  forwarded.set("Content-Security-Policy", headers["Content-Security-Policy"]);

  forwarded.set("x-pollybase-request-path",request.nextUrl.pathname+request.nextUrl.search);
  const endpointReference=endpointHostReference(request.headers.get('host')??'');
  if(endpointReference){
    const target=request.nextUrl.clone();
    target.pathname='/api/gateway/'+endpointReference+(target.pathname==='/'?'':target.pathname);
    const canonical=new Request(target,{method:request.method,headers:request.headers});
    const response=isCrossOriginWrite(canonical)?new NextResponse('Forbidden',{status:403}):NextResponse.rewrite(target,{request:{headers:forwarded}});
    for(const [name,value] of Object.entries(headers))response.headers.set(name,value);
    response.headers.set('Cache-Control','no-store');
    return response;
  }
  let authResponse:NextResponse|undefined;
  if(request.nextUrl.pathname==='/dashboard'||request.nextUrl.pathname.startsWith('/dashboard/')){
    try{
      const user=await findSession(sessionTokenFromHeader(request.headers.get('cookie')));
      const owner=request.nextUrl.pathname.split('/')[2];
      if(!user){
        authResponse=NextResponse.redirect(new URL(dashboardLoginURL(request.nextUrl.pathname+request.nextUrl.search),request.url));
        authResponse.cookies.set(sessionCookie,'',{...sessionCookieOptions,maxAge:0,expires:new Date(0)});
      }
      else if(owner&&owner!==user.id)authResponse=NextResponse.redirect(new URL('/access-denied',request.url));
      else if(!user.goalAnswered||!user.sourceAnswered)authResponse=NextResponse.redirect(new URL('/onboarding',request.url));
      else if(!user.planSelected)authResponse=NextResponse.redirect(new URL('/onboarding/pricing',request.url));
    }catch{authResponse=new NextResponse('Authentication is temporarily unavailable. Please try again.',{status:503});}
  }
  const response = authResponse??(isCrossOriginWrite(request)
    ? new NextResponse("Forbidden", { status: 403 })
    : NextResponse.next({ request: { headers: forwarded } }));

  for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
  response.headers.set("Cache-Control", "private, no-store");
  if (request.nextUrl.protocol === "https:") {
    response.headers.set("Strict-Transport-Security", "max-age=31536000");
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png|providers/|.*\\.(?:png|jpe?g|svg|woff2)$).*)"],
};
