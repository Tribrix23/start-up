import {idleMinutes} from "@/lib/auth/idle-policy";
import {githubMfaCookie,githubMfaCookieOptions} from '@/lib/auth/github';
import {dashboardReturnTo} from "@/lib/auth/navigation";
import {emailFactorEnabled,issueEmailFactor,verifyEmailFactor,emailFactorCookie,emailFactorOptions} from "@/lib/auth/email-factor";
import {cookies} from 'next/headers';
import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse, type RegistrationResponseJSON,type AuthenticationResponseJSON} from '@simplewebauthn/server';
import {Secret} from 'otpauth';
import QRCode from 'qrcode';
import {currentUser} from '@/lib/auth/current-user';
import {database} from '@/lib/db';
import {emailRequest,emailError} from '@/lib/auth/email-api';
import {VerificationError} from '@/lib/auth/errors';
import {verifyPassword} from '@/lib/auth/passwords';
import {createSession,findSession,sessionCookie,sessionCookieOptions,sessionLifetimeSeconds,tokenHash,userDestination,revokeSession} from '@/lib/auth/sessions';
import {recordBrowserLogin} from '@/lib/auth/browser-login';
import {ensureAuthSchema} from '@/lib/auth/schema';
import {removeFactor,challenge,takeChallenge,securityCookie,securityCookieOptions,factorRequired,otp,recovery,seal,unseal,totp,requireRecentFactor,markVerified,securityLimit} from '@/lib/auth/mfa';
export const runtime='nodejs';
function origin(request:Request){const value=process.env.PUBLIC_ORIGIN??new URL(request.url).origin;const url=new URL(value);if(url.protocol!=='https:'&&!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw new VerificationError('Passkeys require HTTPS.');return {origin:url.origin,rpID:url.hostname};}
export async function GET(){try{const user=await currentUser();if(!user)throw new VerificationError('Sign in first.',401);await ensureAuthSchema();const row=(await database().query('SELECT enabled,email_enabled,require_destructive FROM pollybase_mfa WHERE user_id=$1',[user.id])).rows[0];const keys=(await database().query('SELECT id,created_at FROM pollybase_passkeys WHERE user_id=$1 ORDER BY created_at',[user.id])).rows;const recent=!!(await database().query("SELECT 1 FROM pollybase_sessions WHERE token_hash=$1 AND mfa_verified_at>now()-interval '5 minutes'",[tokenHash((await cookies()).get(sessionCookie)?.value??'')])).rowCount;return Response.json({idleMinutes,recentlyVerified:recent,enabled:row?.enabled??false,emailEnabled:row?.email_enabled??false,requireDestructive:row?.require_destructive??false,passkeys:keys},{headers:{'Cache-Control':'no-store'}});}catch(error){return emailError(error);}}
export async function POST(request:Request){try{await ensureAuthSchema();const body=await emailRequest(request,32768),store=await cookies();const action=String(body.action??'');const {origin:expectedOrigin,rpID}=origin(request);
 if(['login-options','login-verify','login-email'].includes(action)){
 const pending=await takeChallenge(store.get(securityCookie)?.value,'login');await securityLimit(pending.user_id);
 if(action==='login-email'){if(!await emailFactorEnabled(pending.user_id))throw new VerificationError('Email MFA is not enabled.');const value=await issueEmailFactor(pending.user_id,pending.id,'login');store.set(emailFactorCookie,value,emailFactorOptions);return Response.json({sent:true});}
 if(action==='login-options'){const keys=(await database().query('SELECT id FROM pollybase_passkeys WHERE user_id=$1',[pending.user_id])).rows;if(!keys.length)throw new VerificationError('No passkey registered. Use an authenticator or recovery code.');const options=await generateAuthenticationOptions({rpID,userVerification:'required',allowCredentials:keys.map(k=>({id:k.id}))});await database().query('UPDATE pollybase_security_challenges SET challenge=$2 WHERE id=$1',[pending.id,options.challenge]);return Response.json(options,{headers:{'Cache-Control':'no-store'}});}
 let verified=false;
 if(body.credential&&pending.challenge){const credential=body.credential as AuthenticationResponseJSON;const key=(await database().query('SELECT * FROM pollybase_passkeys WHERE id=$1 AND user_id=$2 FOR UPDATE',[credential.id,pending.user_id])).rows[0];if(key){const result=await verifyAuthenticationResponse({response:credential,expectedChallenge:pending.challenge,expectedOrigin,expectedRPID:rpID,requireUserVerification:true,credential:{id:key.id,publicKey:key.public_key,counter:Number(key.counter),transports:key.transports}});if(result.verified){const updated=await database().query('UPDATE pollybase_passkeys SET counter=$3 WHERE id=$1 AND counter=$2 RETURNING id',[key.id,key.counter,result.authenticationInfo.newCounter]);verified=!!updated.rowCount;}}}
 else if(body.method==='email'&&await emailFactorEnabled(pending.user_id))verified=await verifyEmailFactor(pending.user_id,pending.id,'login',store.get(emailFactorCookie)?.value,String(body.code??''));
 else verified=await otp(pending.user_id,String(body.code??''));
 if(!verified)throw new VerificationError('Invalid authenticator, recovery code, or passkey.',401);
 const consumed=await database().query('DELETE FROM pollybase_security_challenges WHERE id=$1 RETURNING id',[pending.id]);if(!consumed.rowCount)throw new VerificationError('Challenge already used.',401);
 await revokeSession(store.get(sessionCookie)?.value);const session=await createSession(database(),pending.user_id);await markVerified(session.token);await recordBrowserLogin(request,session.token);store.set(sessionCookie,session.token,{...sessionCookieOptions,expires:session.expiresAt});store.set(securityCookie,'',{...securityCookieOptions,maxAge:0});store.set(githubMfaCookie,'',{...githubMfaCookieOptions,maxAge:0});const user=await findSession(session.token);if(!user)throw Error('Session unavailable');const destination=userDestination(user);return Response.json({redirect:dashboardReturnTo(body.returnTo)??(destination.startsWith('/dashboard/')?'/onboarding/launch':destination)},{headers:{'Cache-Control':'no-store'}});
 }
 const user=await currentUser(),token=store.get(sessionCookie)?.value;if(!user||!token)throw new VerificationError('Sign in first.',401);await securityLimit(user.id);

 // Reauthentication options must be available before requiring a recent factor.
 if(action==='reauth-passkey-options'){
  const keys=(await database().query('SELECT id FROM pollybase_passkeys WHERE user_id=$1',[user.id])).rows;
  if(!keys.length)throw new VerificationError('No passkey is registered for this account.');
  const options=await generateAuthenticationOptions({rpID,userVerification:'required',allowCredentials:keys.map(key=>({id:key.id}))});
  store.set(securityCookie,await challenge(user.id,'reauth',tokenHash(token),options.challenge),securityCookieOptions);
  return Response.json(options,{headers:{'Cache-Control':'no-store'}});
 }
 if(action==='reauth-passkey'){
  const pending=await takeChallenge(store.get(securityCookie)?.value,'reauth');
  if(pending.user_id!==user.id||pending.session_hash!==tokenHash(token))throw new VerificationError('Verification session changed.',401);
  const credential=body.credential as AuthenticationResponseJSON;
  if(!credential?.id||!pending.challenge)throw new VerificationError('Passkey verification failed.',401);
  const key=(await database().query('SELECT id,public_key,counter,transports FROM pollybase_passkeys WHERE id=$1 AND user_id=$2',[credential.id,user.id])).rows[0];
  if(!key)throw new VerificationError('Passkey verification failed.',401);
  const result=await verifyAuthenticationResponse({response:credential,expectedChallenge:pending.challenge,expectedOrigin,expectedRPID:rpID,requireUserVerification:true,credential:{id:key.id,publicKey:key.public_key,counter:Number(key.counter),transports:key.transports}});
  if(!result.verified)throw new VerificationError('Passkey verification failed.',401);
  const client=await database().connect();
  try{
   await client.query('BEGIN');
   const consumed=await client.query('DELETE FROM pollybase_security_challenges WHERE id=$1 RETURNING id',[pending.id]);
   if(!consumed.rowCount)throw new VerificationError('Verification has already been used.',401);
   const updated=await client.query('UPDATE pollybase_passkeys SET counter=$3 WHERE id=$1 AND counter=$2 RETURNING id',[key.id,key.counter,result.authenticationInfo.newCounter]);
   if(!updated.rowCount)throw new VerificationError('Passkey changed. Please try again.',401);
   const session=await client.query("UPDATE pollybase_sessions SET mfa_verified_at=now() WHERE token_hash=$1 AND user_id=$2 AND expires_at>now() AND created_at>now()-$3 * interval '1 second' RETURNING user_id",[tokenHash(token),user.id,sessionLifetimeSeconds]);
   if(!session.rowCount)throw new VerificationError('Sign in again to continue.',401);
   await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error}finally{client.release()}
  store.set(securityCookie,'',{...securityCookieOptions,maxAge:0});
  return Response.json({verified:true},{headers:{'Cache-Control':'no-store'}});
 }
 if(action==='email-reauth'){if(!await emailFactorEnabled(user.id))throw new VerificationError('Enable email MFA first.');store.set(emailFactorCookie,await issueEmailFactor(user.id,tokenHash(token),'reauth'),emailFactorOptions);return Response.json({sent:true});}
 if(action==='reauth'){if(!await otp(user.id,String(body.code??''))&&!(await emailFactorEnabled(user.id)&&await verifyEmailFactor(user.id,tokenHash(token),'reauth',store.get(emailFactorCookie)?.value,String(body.code??''))))throw new VerificationError('Invalid authenticator or recovery code.');await markVerified(token);return Response.json({verified:true});}
 const needsPassword=['email-disable-start','email-disable','totp-disable','passkey-remove'].includes(action)||(action==='policy'&&body.enabled!==true);
 if(needsPassword){const stored=(await database().query('SELECT password_hash FROM pollybase_users WHERE id=$1',[user.id])).rows[0];if(typeof body.password!=='string'||body.password.length>256||!await verifyPassword(body.password,stored.password_hash))throw new VerificationError('Current password is incorrect.',401);}
 const enrolling=['email-start','email-confirm','totp-start','totp-confirm','passkey-options','passkey-register'].includes(action);
 if(!['email-disable-start','email-disable','totp-disable','passkey-remove'].includes(action))await requireRecentFactor(user.id,token,enrolling);
 // Email removal already proves possession using its own short-lived, session-bound code.
 if(['totp-disable','passkey-remove'].includes(action)&&!await factorRequired(user.id))throw new VerificationError('Enable MFA first.',403);
 if(action==='email-disable-start'){if(!await emailFactorEnabled(user.id))throw new VerificationError('Email MFA is already disabled.');store.set(emailFactorCookie,await issueEmailFactor(user.id,tokenHash(token),'disable'),emailFactorOptions);return Response.json({sent:true});}
 if(action==='email-start'){store.set(emailFactorCookie,await issueEmailFactor(user.id,tokenHash(token),'enroll'),emailFactorOptions);return Response.json({sent:true});}
 if(action==='email-confirm'){if(!await verifyEmailFactor(user.id,tokenHash(token),'enroll',store.get(emailFactorCookie)?.value,String(body.code??'')))throw new VerificationError('Incorrect or expired email code.');await database().query('INSERT INTO pollybase_mfa(user_id,email_enabled) VALUES($1,true) ON CONFLICT(user_id) DO UPDATE SET email_enabled=true',[user.id]);await markVerified(token);await database().query('DELETE FROM pollybase_sessions WHERE user_id=$1 AND token_hash<>$2',[user.id,tokenHash(token)]);return Response.json({codes:await recovery(user.id)},{headers:{'Cache-Control':'no-store'}});}
 if(action==='email-disable'){await removeFactor(user.id,token,{method:'email',cookie:store.get(emailFactorCookie)?.value,code:String(body.code??'')});return Response.json({saved:true});}
 if(action==='totp-start'){if((await database().query('SELECT 1 FROM pollybase_mfa WHERE user_id=$1 AND enabled',[user.id])).rowCount)throw new VerificationError('Authenticator already enabled.');const secret=new Secret({size:20}).base32;const encrypted=await seal(secret);await database().query("INSERT INTO pollybase_mfa(user_id,pending_secret,pending_until) VALUES($1,$2,now()+interval '10 minutes') ON CONFLICT(user_id) DO UPDATE SET pending_secret=$2,pending_until=now()+interval '10 minutes'",[user.id,encrypted]);const generator=totp(secret);generator.label=user.email;const uri=generator.toString();return Response.json({secret,qr:await QRCode.toDataURL(uri)},{headers:{'Cache-Control':'no-store'}});}
 if(action==='totp-confirm'){const row=(await database().query('SELECT pending_secret FROM pollybase_mfa WHERE user_id=$1 AND pending_until>now() AND NOT enabled',[user.id])).rows[0];if(!row)throw new VerificationError('Start authenticator enrollment again.');const generator=totp(await unseal(row.pending_secret));const delta=generator.validate({token:String(body.code??''),window:1});if(delta===null)throw new VerificationError('Incorrect authenticator code.');const updated=await database().query('UPDATE pollybase_mfa SET secret=pending_secret,pending_secret=NULL,pending_until=NULL,enabled=true,last_step=$3 WHERE user_id=$1 AND pending_secret=$2 AND NOT enabled RETURNING user_id',[user.id,row.pending_secret,Math.floor(Date.now()/30000)+delta]);if(!updated.rowCount)throw new VerificationError('Enrollment already completed.');await markVerified(token);await database().query('DELETE FROM pollybase_sessions WHERE user_id=$1 AND token_hash<>$2',[user.id,tokenHash(token)]);return Response.json({codes:await recovery(user.id)},{headers:{'Cache-Control':'no-store'}});}
 if(action==='totp-disable'){await removeFactor(user.id,token,{method:'authenticator'});return Response.json({saved:true});}
 if(action==='recovery'){if(!await factorRequired(user.id))throw new VerificationError('Enable an authenticator or passkey first.');return Response.json({codes:await recovery(user.id)},{headers:{'Cache-Control':'no-store'}});}
 if(action==='passkey-options'){const keys=(await database().query('SELECT id FROM pollybase_passkeys WHERE user_id=$1',[user.id])).rows;const options=await generateRegistrationOptions({rpName:'Pollybase',rpID,userName:user.email,userID:new TextEncoder().encode(user.id),attestationType:'none',authenticatorSelection:{residentKey:'required',userVerification:'required'},excludeCredentials:keys.map(k=>({id:k.id})),supportedAlgorithmIDs:[-7,-257]});const value=await challenge(user.id,'register',tokenHash(token),options.challenge);store.set(securityCookie,value,securityCookieOptions);return Response.json(options,{headers:{'Cache-Control':'no-store'}});}
 if(action==='passkey-register'){const pending=await takeChallenge(store.get(securityCookie)?.value,'register');if(pending.user_id!==user.id||pending.session_hash!==tokenHash(token))throw new VerificationError('Registration session changed.');const result=await verifyRegistrationResponse({response:body.credential as RegistrationResponseJSON,expectedChallenge:pending.challenge,expectedOrigin,expectedRPID:rpID,requireUserVerification:true,supportedAlgorithmIDs:[-7,-257]});if(!result.verified)throw new VerificationError('Passkey verification failed.');const client=await database().connect();try{await client.query('BEGIN');const used=await client.query('DELETE FROM pollybase_security_challenges WHERE id=$1 RETURNING id',[pending.id]);if(!used.rowCount)throw new VerificationError('Challenge already used.');const key=result.registrationInfo.credential;await client.query('INSERT INTO pollybase_passkeys(id,user_id,public_key,counter,transports) VALUES($1,$2,$3,$4,$5)',[key.id,user.id,Buffer.from(key.publicKey),key.counter,JSON.stringify(key.transports??[])]);await client.query('COMMIT');}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}await markVerified(token);await database().query('DELETE FROM pollybase_sessions WHERE user_id=$1 AND token_hash<>$2',[user.id,tokenHash(token)]);return Response.json({saved:true,codes:await recovery(user.id)},{headers:{'Cache-Control':'no-store'}});}
 if(action==='passkey-remove'){await removeFactor(user.id,token,{method:'passkey',id:String(body.id??'')});return Response.json({saved:true});}
 if(action==='policy'){if(!await factorRequired(user.id))throw new VerificationError('Enable MFA first.');await database().query('INSERT INTO pollybase_mfa(user_id,require_destructive) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET require_destructive=$2',[user.id,body.enabled===true]);return Response.json({saved:true});}
 throw new VerificationError('Invalid security action.');
 }catch(error){return emailError(error);}}
