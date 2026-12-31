import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {currentUser} from '@/lib/auth/current-user';
import {consumeGithub,exchangeGithub,resolveGithub,githubConfiguration,githubCookie,githubCookieOptions,githubMfaCookie,githubMfaCookieOptions} from '@/lib/auth/github';
import {createSession,findSession} from '@/lib/auth/sessions';
import {database} from '@/lib/db';
import {revokeSession,sessionCookie,sessionCookieOptions,tokenHash,userDestination} from '@/lib/auth/sessions';
import {sessionTokenFromHeader} from '@/lib/auth/session-policy';
import {recordBrowserLogin} from '@/lib/auth/browser-login';
import {challenge,factorRequired,securityCookie,securityCookieOptions,requireRecentFactor} from '@/lib/auth/mfa';
import {VerificationError} from '@/lib/auth/errors';
import {emailFactorEnabled,issueEmailFactor,emailFactorCookie,emailFactorOptions} from '@/lib/auth/email-factor';

export const runtime='nodejs';
export async function GET(request:Request){
 const url=new URL(request.url),store=await cookies();let account:string|null=null,returnTo:string|null=null,entry='login';
 const redirect=(path:string)=>{
  const response=NextResponse.redirect(new URL(path,githubConfiguration().origin));
  response.cookies.set(githubCookie,'',{...githubCookieOptions,maxAge:0});
  response.headers.set('Cache-Control','no-store');response.headers.set('Referrer-Policy','no-referrer');return response;
 };
 try{
  githubConfiguration();
  const transaction=await consumeGithub(url.searchParams.get('state'),store.get(githubCookie)?.value);
  returnTo=transaction.return_to;entry=transaction.intent==='register'?'register':'login';
  const user=await currentUser(),oldToken=sessionTokenFromHeader(request.headers.get('cookie'));
  if(transaction.intent==='link'){
   if(!user||user.id!==transaction.link_user||!oldToken||tokenHash(oldToken)!==transaction.link_session_hash)throw new VerificationError('Account changed during GitHub connection.',401);
   await requireRecentFactor(user.id,oldToken);account=user.id;
  }else if(user)throw new VerificationError('Account changed during GitHub sign-in.',401);
  if(url.searchParams.has('error'))return redirect(account?`/dashboard/${account}/account?tab=security&github=canceled`:`/authenticate/${entry}?github=canceled${returnTo?'&next='+encodeURIComponent(returnTo):''}`);
  const identity=await exchangeGithub(url.searchParams.get('code')??'',transaction.verifier);
  const userId=await resolveGithub(identity,transaction);
  if(transaction.intent==='link')return redirect(`/dashboard/${userId}/account?tab=security&github=connected`);
  if(await factorRequired(userId)){
   const pending=await challenge(userId,'login');store.set(securityCookie,pending,securityCookieOptions);store.set(githubMfaCookie,pending,githubMfaCookieOptions);
   if(await emailFactorEnabled(userId)){try{store.set(emailFactorCookie,await issueEmailFactor(userId,tokenHash(pending),'login'),emailFactorOptions)}catch{/* Enrolled authenticator and recovery methods remain available. */}}
   return redirect('/authenticate/github'+(transaction.return_to?'?next='+encodeURIComponent(transaction.return_to):''));
  }
  const session=await createSession(database(),userId);
  await recordBrowserLogin(request,session.token);await revokeSession(oldToken);
  const signedIn=await findSession(session.token);if(!signedIn)throw Error('Session unavailable');
  store.set(sessionCookie,session.token,{...sessionCookieOptions,expires:session.expiresAt});
  return redirect(transaction.return_to??userDestination(signedIn));
 }catch(error){
  const reason=error instanceof VerificationError?(error.status===409?'link_required':error.status===404?'not_registered':error.message.includes('verified email')?'verified_email_required':error.status===401?'expired':'failed'):'failed';
  // Configuration failures still produce a safe local destination.
  try{return redirect(account?`/dashboard/${account}/account?tab=security&github=${reason}`:`/authenticate/${entry}?github=${reason}${returnTo?'&next='+encodeURIComponent(returnTo):''}`)}catch{return new Response('GitHub sign-in is unavailable. Please return to sign in.',{status:503,headers:{'Cache-Control':'no-store'}})}
 }
}
