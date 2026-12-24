import 'server-only';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {database} from '../db.ts';
import {ensureAuthSchema} from './schema.ts';
import {tokenHash} from './sessions.ts';
import {hashPassword} from './passwords.ts';
import {VerificationError} from './errors.ts';
import {dashboardReturnTo} from './navigation.ts';

export type GithubIntent='login'|'register'|'link';
export const githubCookie=process.env.NODE_ENV==='production'?'__Host-pollybase_github':'pollybase_github';
export const githubCookieOptions={httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax' as const,path:'/',maxAge:600};
export const githubMfaCookie='pollybase_github_mfa';
export const githubMfaCookieOptions={...githubCookieOptions,path:'/authenticate/github',maxAge:300};
export type GithubIdentity={subject:string;login:string;email:string;firstName:string;lastName:string};
export type GithubTransaction={intent:GithubIntent;return_to:string|null;verifier:string;link_user:string|null;link_session_hash:string|null;link_version?:string|number};

export function githubConfiguration(){
 const clientId=process.env.GITHUB_CLIENT_ID,clientSecret=process.env.GITHUB_CLIENT_SECRET;
 if(!clientId||!clientSecret)throw new VerificationError('GitHub sign-in is not configured yet. Use email sign-in for now.',503);
 const redirectUri=process.env.GITHUB_REDIRECT_URI??(process.env.PUBLIC_ORIGIN?new URL('/api/auth/github/callback',process.env.PUBLIC_ORIGIN).href:process.env.NODE_ENV!=='production'?'http://localhost:3000/api/auth/github/callback':'');
 let url:URL;try{url=new URL(redirectUri)}catch{throw new VerificationError('GitHub sign-in is unavailable.',503)}
 if((url.protocol!=='https:'&&!(process.env.NODE_ENV!=='production'&&url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)))||url.pathname!=='/api/auth/github/callback'||url.search||url.hash||url.username||url.password)throw new VerificationError('GitHub sign-in is unavailable.',503);
 return {clientId,clientSecret,redirectUri:url.href,origin:url.origin};
}

export async function beginGithub(intent:GithubIntent,returnTo?:unknown,link?:{userId:string;sessionToken:string}){
 if(intent==='link'&&!link)throw new VerificationError('Sign in before connecting GitHub.',401);
 const config=githubConfiguration();await ensureAuthSchema();
 const limit=await database().query("INSERT INTO pollybase_login_limits(id,window_started,attempts) VALUES('github:global',now(),1) ON CONFLICT(id) DO UPDATE SET attempts=CASE WHEN pollybase_login_limits.window_started<now()-interval '15 minutes' THEN 1 ELSE pollybase_login_limits.attempts+1 END,window_started=CASE WHEN pollybase_login_limits.window_started<now()-interval '15 minutes' THEN now() ELSE pollybase_login_limits.window_started END WHERE pollybase_login_limits.window_started<now()-interval '15 minutes' OR pollybase_login_limits.attempts<1000 RETURNING id");
 if(!limit.rowCount)throw new VerificationError('Too many sign-in attempts. Please try again later.',429);
 const state=randomBytes(32).toString('hex'),browser=randomBytes(32).toString('hex'),verifier=randomBytes(32).toString('base64url');
 await database().query("DELETE FROM pollybase_oauth_transactions WHERE expires_at<now()");
 const version=link?(await database().query('SELECT github_link_version FROM pollybase_users WHERE id=$1',[link.userId])).rows[0]?.github_link_version??0:0;
 await database().query('INSERT INTO pollybase_oauth_transactions(state_hash,browser_hash,verifier,intent,return_to,link_user,link_session_hash,link_version) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[tokenHash(state),tokenHash(browser),verifier,intent,dashboardReturnTo(returnTo),link?.userId??null,link?tokenHash(link.sessionToken):null,version]);
 const authorization=new URL('https://github.com/login/oauth/authorize');
 authorization.search=new URLSearchParams({client_id:config.clientId,redirect_uri:config.redirectUri,scope:'user:email',state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',prompt:'select_account',allow_signup:intent==='register'?'true':'false'}).toString();
 return {url:authorization.href,browser};
}

export async function consumeGithub(state:string|null,browser:string|undefined):Promise<GithubTransaction>{
 if(!state||!browser||!/^[a-f0-9]{64}$/.test(state)||!/^[a-f0-9]{64}$/.test(browser))throw new VerificationError('GitHub sign-in expired. Please try again.',401);
 await ensureAuthSchema();
 const result=await database().query('DELETE FROM pollybase_oauth_transactions WHERE state_hash=$1 AND browser_hash=$2 AND expires_at>now() RETURNING intent,return_to,verifier,link_user,link_session_hash,link_version',[tokenHash(state),tokenHash(browser)]);
 if(!result.rows[0])throw new VerificationError('GitHub sign-in expired. Please try again.',401);
 return result.rows[0];
}

export function githubProfile(user:unknown,emails:unknown):GithubIdentity{
 const profile=user as {id?:unknown;login?:unknown;name?:unknown};
 if(!profile||!Number.isSafeInteger(profile.id)||Number(profile.id)<=0||typeof profile.login!=='string'||!profile.login||profile.login.length>100||!Array.isArray(emails))throw new VerificationError('GitHub could not verify your account.',401);
 const verified=emails.filter((row):row is {email:string;verified:true;primary?:boolean}=>!!row&&row.verified===true&&typeof row.email==='string'&&row.email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email));
 const email=(verified.find(row=>row.primary===true)??verified[0])?.email.toLowerCase();
 if(!email)throw new VerificationError('Add a verified email address to GitHub, then try again.',400);
 const parts=(typeof profile.name==='string'?profile.name:profile.login).replace(/[\u0000-\u001f\u007f]/g,'').trim().split(/\s+/);
 return {subject:String(profile.id),login:profile.login,email,firstName:(parts[0]||profile.login).slice(0,100),lastName:(parts.slice(1).join(' ')||'GitHub').slice(0,100)};
}

export async function exchangeGithub(code:string,verifier:string):Promise<GithubIdentity>{
 if(!code||code.length>512||/[\u0000-\u0020]/.test(code))throw new VerificationError('GitHub returned an invalid sign-in response.',400);
 const config=githubConfiguration();
 const response=await fetch('https://github.com/login/oauth/access_token',{method:'POST',headers:{Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:config.clientId,client_secret:config.clientSecret,redirect_uri:config.redirectUri,code,code_verifier:verifier}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
 const token=await response.json();
 if(!response.ok||typeof token.access_token!=='string'||token.token_type?.toLowerCase()!=='bearer')throw new VerificationError('GitHub sign-in failed. Please try again.',401);
 const headers={Accept:'application/vnd.github+json',Authorization:'Bearer '+token.access_token,'User-Agent':'Pollybase','X-GitHub-Api-Version':'2026-03-10'};
 const responses=await Promise.all([fetch('https://api.github.com/user',{headers,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)}),fetch('https://api.github.com/user/emails?per_page=100',{headers,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)})]);
 if(responses.some(result=>!result.ok))throw new VerificationError('GitHub could not verify your account and email.',401);
 return githubProfile(await responses[0].json(),await responses[1].json());
}

export async function resolveGithub(identity:GithubIdentity,transaction:GithubTransaction){
 await ensureAuthSchema();const client=await database().connect();
 try{
  await client.query('BEGIN');
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['github:'+identity.subject]);
  const linked=await client.query("SELECT user_id FROM pollybase_oauth_identities WHERE provider='github' AND subject=$1",[identity.subject]);
  if(transaction.intent==='link'){
   if(!transaction.link_user)throw new VerificationError('Sign in again before connecting GitHub.',401);
   const current=(await client.query('SELECT github_link_version FROM pollybase_users WHERE id=$1 FOR UPDATE',[transaction.link_user])).rows[0];
   if(!current||String(current.github_link_version)!==String(transaction.link_version??0))throw new VerificationError('This GitHub connection was canceled. Start again.',409);
   if(linked.rows[0]&&linked.rows[0].user_id!==transaction.link_user)throw new VerificationError('This GitHub account is already connected to another Pollybase account.',409);
   const own=await client.query("SELECT subject FROM pollybase_oauth_identities WHERE provider='github' AND user_id=$1",[transaction.link_user]);
   if(own.rows[0]&&own.rows[0].subject!==identity.subject)throw new VerificationError('A different GitHub account is already connected.',409);
   await client.query("INSERT INTO pollybase_oauth_identities(provider,subject,user_id) VALUES('github',$1,$2) ON CONFLICT DO NOTHING",[identity.subject,transaction.link_user]);
   await client.query('COMMIT');return transaction.link_user;
  }
  if(linked.rows[0]){await client.query('COMMIT');return linked.rows[0].user_id as string}
  if((await client.query('SELECT id FROM pollybase_users WHERE email=$1',[identity.email])).rowCount)throw new VerificationError('An account already uses this email. Sign in with your password, then connect GitHub in Account → Security.',409);
  if(transaction.intent!=='register')throw new VerificationError('No Pollybase account is connected to this GitHub account. Choose Sign up to create one.',404);
  const userId=randomUUID();
  await client.query('INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,$3)',[userId,identity.email,await hashPassword(randomBytes(32).toString('hex'))]);
  await client.query('INSERT INTO pollybase_profiles(user_id,first_name,last_name) VALUES($1,$2,$3)',[userId,identity.firstName,identity.lastName]);
  await client.query("INSERT INTO pollybase_oauth_identities(provider,subject,user_id) VALUES('github',$1,$2)",[identity.subject,userId]);
  await client.query('COMMIT');return userId;
 }catch(error){await client.query('ROLLBACK');if(error&&typeof error==='object'&&'code' in error&&error.code==='23505')throw new VerificationError('This email or GitHub account is already registered. Sign in to your existing account.',409);throw error}finally{client.release()}
}
