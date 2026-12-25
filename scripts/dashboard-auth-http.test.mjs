import assert from 'node:assert/strict';
import test from 'node:test';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {Pool} from 'pg';
import {hashPassword} from '../lib/auth/passwords.ts';

test('dashboard sessions enforce login, account ownership, return paths, expiry and revocation',{skip:!process.env.TEST_APP_URL||!process.env.TEST_DATABASE_URL},async()=>{
 const origin=new URL(process.env.TEST_APP_URL).origin;
 assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
 const db=new Pool({connectionString:process.env.TEST_DATABASE_URL,connectionTimeoutMillis:5000});
 const owners=[randomUUID(),randomUUID()],cluster=randomUUID(),name='auth-check-'+randomBytes(4).toString('hex');
 const tokens=owners.map(()=>randomBytes(32).toString('hex'));
 const hash=value=>createHash('sha256').update(value).digest('hex');
 const cookie=token=>'pollybase_session='+token;
 const target=`/dashboard/${owners[0]}/${name}/workspace?=events`;
 const password='Local-guard-test-only-2026!';
 const request=async(path,token,options={})=>fetch(origin+path,{...options,headers:{...(token?{cookie:cookie(token)}:{}),...options.headers},redirect:'manual'});
 try{
  for(let i=0;i<owners.length;i++){
   await db.query("INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,$3)",[owners[i],owners[i]+'@example.invalid',await hashPassword(password)]);
   await db.query("INSERT INTO pollybase_profiles(user_id,first_name,last_name) VALUES($1,'Guard','Fixture')",[owners[i]]);
   await db.query("INSERT INTO pollybase_onboarding_goals(user_id,skipped) VALUES($1,true)",[owners[i]]);
   await db.query("INSERT INTO pollybase_onboarding_sources(user_id,skipped) VALUES($1,true)",[owners[i]]);
   await db.query("INSERT INTO pollybase_user_plans(user_id,plan,billing) VALUES($1,'developer','monthly')",[owners[i]]);
   await db.query("INSERT INTO pollybase_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '7 days')",[hash(tokens[i]),owners[i]]);
  }
  await db.query("INSERT INTO pollybase_clusters(id,user_id,name,plan,password_hash,topology,audience) VALUES($1,$2,$3,'Developer','fixture','Custom','Personal')",[cluster,owners[0],name]);
  for(const token of [undefined,'a'.repeat(64),'invalid']){
   const response=await request(target,token);assert.equal(response.status,307);const location=new URL(response.headers.get('location'),origin);
   assert.equal(location.pathname,'/authenticate/login');assert.equal(location.searchParams.get('next'),target);assert.ok(!(await response.text()).includes('Filter events and rules'));
  }
  const wrong=await request(target,tokens[1]);assert.equal(wrong.status,307);assert.equal(new URL(wrong.headers.get('location'),origin).pathname,'/access-denied');
  const denied=await request('/access-denied',tokens[1]);assert.equal(denied.status,200);const denial=await denied.text();assert.ok(denial.includes('You are not authorized to access this workspace'));assert.ok(denial.includes('>OK</button>'));
  const authorized=await request(target,tokens[0]);assert.equal(authorized.status,200);assert.ok((await authorized.text()).includes('Filter events and rules'));
  for(const [token,status] of [[undefined,401],[tokens[1],404],[tokens[0],200]])assert.equal((await request(`/api/clusters/${cluster}/events`,token)).status,status);
  const login=await request('/api/auth/login',tokens[1],{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({email:owners[1]+'@example.invalid',password,returnTo:target})});
  assert.equal(login.status,200);assert.equal((await login.json()).redirect,target);
  const nextCookie=login.headers.getSetCookie().find(value=>value.startsWith('pollybase_session='));assert.ok(nextCookie);assert.match(nextCookie,/HttpOnly/i);assert.match(nextCookie,/Max-Age=2592000/i);
  const newToken=nextCookie.split(';')[0].split('=')[1];assert.notEqual(newToken,tokens[1]);
  assert.equal((await request('/api/auth/session',tokens[1])).status,401);
  const afterLogin=await request(target,newToken);assert.equal(afterLogin.status,307);assert.match(afterLogin.headers.get('location'),/\/access-denied$/);
  const duplicate=await request(target,undefined,{headers:{cookie:`pollybase_session=${tokens[0]}; pollybase_session=${newToken}`}});assert.equal(duplicate.status,307);assert.match(duplicate.headers.get('location'),/\/authenticate\/login/);
  await db.query("UPDATE pollybase_sessions SET last_seen_at=now()-interval '14 days',created_at=now()-interval '20 days',expires_at=now()+interval '10 days' WHERE token_hash=$1",[hash(tokens[0])]);
  assert.equal((await request('/api/auth/session',tokens[0])).status,200);assert.equal((await request(`/api/clusters/${cluster}/events`,tokens[0])).status,200);assert.equal((await request(target,tokens[0])).status,200);
  await db.query("UPDATE pollybase_sessions SET last_seen_at=now(),created_at=now()-interval '31 days',expires_at=now()+interval '90 days' WHERE token_hash=$1",[hash(tokens[0])]);
  assert.equal((await request('/api/auth/session',tokens[0])).status,401);assert.equal((await request(`/api/clusters/${cluster}/events`,tokens[0])).status,401);
  await db.query("UPDATE pollybase_sessions SET created_at=now(),expires_at=now()-interval '1 second' WHERE token_hash=$1",[hash(tokens[0])]);
  assert.equal((await request('/api/auth/session',tokens[0])).status,401);assert.equal((await request(`/api/clusters/${cluster}/events`,tokens[0])).status,401);
  await db.query('DELETE FROM pollybase_sessions WHERE token_hash=$1',[hash(newToken)]);assert.equal((await request('/api/auth/session',newToken)).status,401);
  const csrf=await request('/api/auth/login',undefined,{method:'POST',headers:{origin:'https://other.invalid','content-type':'application/json'},body:'{}'});assert.equal(csrf.status,403);
  console.log('Verified anonymous, wrong-account, correct-account, post-login return, cookie ambiguity, fixation rotation, inactive session persistence, 30-day absolute expiry, stored expiry, revocation, API ownership and CSRF flows.');
 }finally{
  await db.query('DELETE FROM pollybase_clusters WHERE id=$1',[cluster]);
  await db.query('DELETE FROM pollybase_users WHERE id=ANY($1::uuid[])',[owners]);
  await db.end();
 }
});
