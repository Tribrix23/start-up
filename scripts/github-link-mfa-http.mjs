import assert from 'node:assert/strict';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {Client} from 'pg';
import {hashPassword} from '../lib/auth/passwords.ts';
import {seal,totp} from '../lib/auth/mfa.ts';
import {Secret} from 'otpauth';
if(!process.env.TEST_DATABASE_URL||!process.env.TEST_APP_URL)throw Error('Set TEST_DATABASE_URL and TEST_APP_URL for this disposable-account test.');
process.env.DATABASE_URL=process.env.TEST_DATABASE_URL;
const db=new Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:15000});await db.connect();
const id=randomUUID(),other=randomUUID(),token=randomBytes(32).toString('hex'),otherToken=randomBytes(32).toString('hex'),password='Temporary-github-mfa-check-2026!';
const origin=new URL(process.env.TEST_APP_URL).origin;assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
const hash=value=>createHash('sha256').update(value).digest('hex'),cookie='pollybase_session='+token;
const post=async(path,body,session=cookie)=>{const response=await fetch(origin+path,{method:'POST',headers:{origin,'content-type':'application/json',cookie:session},body:JSON.stringify(body)});return{response,body:await response.json()}};
const link=()=>post('/api/auth/github',{intent:'link',password});
const unverify=()=>db.query('UPDATE pollybase_sessions SET mfa_verified_at=NULL WHERE token_hash=$1',[hash(token)]);
try{
 for(const [user,session] of [[id,token],[other,otherToken]]){
  await db.query('INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,$3)',[user,user+'@example.invalid',await hashPassword(password)]);
  await db.query("INSERT INTO pollybase_profiles(user_id,first_name,last_name) VALUES($1,'GitHub','MFA')",[user]);
  await db.query("INSERT INTO pollybase_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '5 minutes')",[hash(session),user]);
 }
 const secret=new Secret({size:20}).base32;
 await db.query('INSERT INTO pollybase_mfa(user_id,enabled,secret) VALUES($1,true,$2)',[id,await seal(secret)]);
 let result=await link();assert.equal(result.response.status,403);assert.equal(result.body.mfaRequired,true);assert.equal(result.body.factors.authenticatorEnabled,true);assert.equal(result.body.url,undefined);
 assert.equal((await db.query('SELECT count(*)::int AS count FROM pollybase_oauth_transactions WHERE link_user=$1',[id])).rows[0].count,0);
 result=await post('/api/auth/security',{action:'reauth',code:'invalid'});assert.equal(result.response.status,400);
 result=await post('/api/auth/security',{action:'reauth',code:totp(secret).generate()});assert.equal(result.response.status,200);
 result=await link();assert.equal(result.response.status,200);assert.equal(new URL(result.body.url).origin,'https://github.com');
 console.log('PASS: Password confirmation requests MFA in-place; a valid authenticator code unlocks the GitHub redirect, without marking the account connected.');
 const subject='disconnect-test-'+randomUUID();
 await db.query("INSERT INTO pollybase_oauth_identities(provider,subject,user_id) VALUES('github',$1,$2)",[subject,id]);
 result=await post('/api/auth/github',{intent:'unlink',password:'incorrect-password'});assert.equal(result.response.status,401);
 result=await post('/api/auth/github',{intent:'unlink',password},'pollybase_session='+otherToken);assert.equal(result.response.status,200);
 assert.equal((await db.query("SELECT count(*)::int AS count FROM pollybase_oauth_identities WHERE user_id=$1",[id])).rows[0].count,1);
 await unverify();result=await post('/api/auth/github',{intent:'unlink',password});assert.equal(result.response.status,403);assert.equal(result.body.mfaRequired,true);
 const recovery=randomBytes(16).toString('hex');await db.query('INSERT INTO pollybase_recovery_codes(user_id,code_hash) VALUES($1,$2)',[id,hash(id+':'+recovery)]);
 result=await post('/api/auth/security',{action:'reauth',code:recovery});assert.equal(result.response.status,200);result=await post('/api/auth/security',{action:'reauth',code:recovery});assert.equal(result.response.status,400);
 console.log('PASS: Recovery codes remain single-use.');
 result=await post('/api/auth/github',{intent:'unlink',password});assert.equal(result.response.status,200);assert.equal(result.body.linked,false);
 assert.equal((await db.query("SELECT count(*)::int AS count FROM pollybase_oauth_identities WHERE user_id=$1",[id])).rows[0].count,0);
 assert.equal((await db.query('SELECT count(*)::int AS count FROM pollybase_oauth_transactions WHERE link_user=$1',[id])).rows[0].count,0);
 const status=await fetch(origin+'/api/auth/github',{headers:{cookie}});assert.equal(status.status,200);assert.equal((await status.json()).linked,false);
 console.log('PASS: Disconnect requires the correct password and MFA, affects only the current account, clears pending links, and keeps the session signed in.');

 await unverify();await db.query('UPDATE pollybase_mfa SET enabled=false,email_enabled=true WHERE user_id=$1',[id]);
 const emailToken=randomBytes(32).toString('hex'),emailCode='482917';await db.query("INSERT INTO pollybase_mfa_email_codes(id,user_id,binding,purpose,code_hash,sent) VALUES($1,$2,$3,'reauth',$4,true)",[hash(emailToken),id,hash(token),hash(emailToken+':'+emailCode)]);
 result=await post('/api/auth/security',{action:'reauth',code:emailCode},cookie+'; pollybase_email_factor='+emailToken);assert.equal(result.response.status,200);
 console.log('PASS: The existing session-bound email verification works in the inline flow; no test emails were sent.');
 await unverify();await db.query('UPDATE pollybase_mfa SET email_enabled=false WHERE user_id=$1',[id]);
 const keyId=randomBytes(24).toString('base64url');await db.query('INSERT INTO pollybase_passkeys(id,user_id,public_key,counter,transports) VALUES($1,$2,$3,0,$4)',[keyId,id,Buffer.from([0]),JSON.stringify([])]);
 result=await link();assert.equal(result.response.status,403);assert.equal(result.body.factors.passkeyEnabled,true);
 result=await post('/api/auth/security',{action:'reauth-passkey-options'});assert.equal(result.response.status,200,JSON.stringify(result.body));assert.ok(result.body.challenge);
 const challengeCookie=result.response.headers.getSetCookie().find(value=>value.startsWith('pollybase_security=')).split(';')[0];
 result=await post('/api/auth/security',{action:'reauth-passkey',credential:{id:keyId}},'pollybase_session='+otherToken+'; '+challengeCookie);assert.equal(result.response.status,401);
 result=await post('/api/auth/security',{action:'reauth-passkey',credential:{id:'unknown-key'}},cookie+'; '+challengeCookie);assert.equal(result.response.status,401);
 assert.equal((await db.query('SELECT mfa_verified_at FROM pollybase_sessions WHERE token_hash=$1',[hash(token)])).rows[0].mfa_verified_at,null);
 assert.equal((await db.query('SELECT count(*)::int AS count FROM pollybase_oauth_identities WHERE user_id=$1',[id])).rows[0].count,0);
 console.log('PASS: Passkey challenges are session-bound; foreign sessions and invalid credentials cannot verify or link GitHub.');
}finally{await db.query('DELETE FROM pollybase_users WHERE id=ANY($1::uuid[])',[[id,other]]);await db.end()}
