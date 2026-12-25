import {cookies} from 'next/headers';
import {currentUser} from '@/lib/auth/current-user';
import {database} from '@/lib/db';
import {emailRequest} from '@/lib/auth/email-api';
import {VerificationError} from '@/lib/auth/errors';
import {beginGoogle,googleCookie,googleCookieOptions,googleConfiguration} from '@/lib/auth/google';
import {ensureAuthSchema} from '@/lib/auth/schema';
import {requireRecentFactor,securityLimit,configuredFactors} from '@/lib/auth/mfa';
import {sessionTokenFromHeader} from '@/lib/auth/session-policy';
import {userDestination} from '@/lib/auth/sessions';
import {verifyPassword} from '@/lib/auth/passwords';

export const runtime='nodejs';
export async function GET(){
 const user=await currentUser();if(!user)return Response.json({error:'Sign in first.'},{status:401});
 await ensureAuthSchema();let configured=true;try{googleConfiguration()}catch{configured=false}
 const result=await database().query("SELECT 1 FROM pollybase_google_identities WHERE client_id=$2 AND user_id=$1",[user.id,process.env.GOOGLE_CLIENT_ID??'']);
 return Response.json({linked:!!result.rowCount,configured},{headers:{'Cache-Control':'no-store'}});
}
export async function POST(request:Request){
 try{
  const body=await emailRequest(request);
  if(body.intent!=='unlink')googleConfiguration();
  if(!['login','register','link','unlink'].includes(String(body.intent)))throw new VerificationError('Choose Google sign-in or signup.');
  const intent=body.intent as 'login'|'register'|'link'|'unlink',user=await currentUser();
  if(user&&intent!=='link'&&intent!=='unlink')return Response.json({redirect:userDestination(user)},{headers:{'Cache-Control':'no-store'}});
  let link:{userId:string;sessionToken:string}|undefined;
  if(intent==='link'||intent==='unlink'){
   const token=sessionTokenFromHeader(request.headers.get('cookie'));
   if(!user||!token)throw new VerificationError('Sign in before connecting Google.',401);
   await securityLimit(user.id);
   const row=(await database().query('SELECT password_hash FROM pollybase_users WHERE id=$1',[user.id])).rows[0];
   if(typeof body.password!=='string'||body.password.length>128||!await verifyPassword(body.password,row.password_hash))throw new VerificationError('Your current password is incorrect.',401);
   try{await requireRecentFactor(user.id,token)}catch(error){
    if(error instanceof VerificationError&&error.status===403)return Response.json({mfaRequired:true,factors:await configuredFactors(user.id),error:'Verify your identity to continue to Google.'},{status:403,headers:{'Cache-Control':'no-store'}});
    throw error;
   }
   link={userId:user.id,sessionToken:token};
  }
  if(intent==='unlink'){
   const client=await database().connect();
   try{
    await client.query('BEGIN');
    await client.query('UPDATE pollybase_users SET google_link_version=google_link_version+1 WHERE id=$1',[user!.id]);
    await client.query("DELETE FROM pollybase_google_identities WHERE client_id=$2 AND user_id=$1",[user!.id,process.env.GOOGLE_CLIENT_ID??'']);
    await client.query('DELETE FROM pollybase_google_flows WHERE link_user=$1',[user!.id]);
    await client.query('COMMIT');
   }catch(error){await client.query('ROLLBACK');throw error}finally{client.release()}
   (await cookies()).set(googleCookie,'',{...googleCookieOptions,maxAge:0});
   return Response.json({linked:false},{headers:{'Cache-Control':'no-store'}});
  }
  const flow=await beginGoogle(intent,body.returnTo,link);
  (await cookies()).set(googleCookie,flow.browser,googleCookieOptions);
  return Response.json({url:flow.url},{headers:{'Cache-Control':'no-store'}});
 }catch(error){return Response.json({error:error instanceof VerificationError?error.message:'Google sign-in is temporarily unavailable. Please try again.'},{status:error instanceof VerificationError?error.status:503,headers:{'Cache-Control':'no-store'}})}
}
