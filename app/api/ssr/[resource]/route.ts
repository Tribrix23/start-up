import {NextRequest} from 'next/server';
import {trustedFrontend} from '@/lib/server-bridge';
import {currentUser} from '@/lib/auth/current-user';
import {githubMfaCookie} from '@/lib/auth/github';
import {googleMfaCookie} from '@/lib/auth/google';
import {githubFactor,loadPreferences} from '@/lib/auth/page-data';

export async function GET(request:NextRequest,{params}:{params:Promise<{resource:string}>}) {
  if (!trustedFrontend(request.headers) || request.headers.get('x-pollybase-render') !== '1')
    return new Response(null,{status:403});
  const {resource}=await params;
  const headers={'cache-control':'private, no-store'};
  if (resource==='github') return Response.json(await githubFactor(request.cookies.get(githubMfaCookie)?.value),{headers});
  if (resource==='google') return Response.json(await githubFactor(request.cookies.get(googleMfaCookie)?.value,'google'),{headers});
  const user=await currentUser();
  if (resource==='session') return Response.json(user,{headers});
  if (resource==='preferences' && user) return Response.json(await loadPreferences(user.id),{headers});
  return new Response(null,{status:404});
}
