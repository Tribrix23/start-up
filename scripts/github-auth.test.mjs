import assert from 'node:assert/strict';
import test from 'node:test';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {Pool} from 'pg';
import {githubProfile,githubConfiguration} from '../lib/auth/github.ts';

test('GitHub identity requires a verified email and uses the provider ID',()=>{
 const profile={id:12345,login:'fixture',name:'Alex Morgan'};
 const result=githubProfile(profile,[{email:'public@example.invalid',verified:false,primary:true},{email:'PRIVATE@example.invalid',verified:true,primary:true}]);
 assert.deepEqual(result,{subject:'12345',login:'fixture',email:'private@example.invalid',firstName:'Alex',lastName:'Morgan'});
 assert.throws(()=>githubProfile(profile,[{email:'unverified@example.invalid',verified:false}]));
 assert.throws(()=>githubProfile({id:'12345',login:'fixture'},[{email:'x@example.invalid',verified:true}]));
});

test('GitHub OAuth configuration rejects unsafe callback origins',()=>{
 process.env.GITHUB_CLIENT_ID='test-client';process.env.GITHUB_CLIENT_SECRET='mock-never-transmitted';
 const previous=process.env.GITHUB_REDIRECT_URI;
 try{for(const value of ['http://external.invalid/api/auth/github/callback','https://example.invalid/wrong','https://user:pass@example.invalid/api/auth/github/callback','https://example.invalid/api/auth/github/callback?next=evil']){process.env.GITHUB_REDIRECT_URI=value;assert.throws(()=>githubConfiguration())}}finally{if(previous===undefined)delete process.env.GITHUB_REDIRECT_URI;else process.env.GITHUB_REDIRECT_URI=previous}
});

test('GitHub OAuth transactions, provider exchange and explicit account linking',{skip:!process.env.TEST_DATABASE_URL},async t=>{
 const admin=new Pool({connectionString:process.env.TEST_DATABASE_URL});const schema='github_test_'+randomBytes(8).toString('hex');await admin.query(`CREATE SCHEMA "${schema}"`);
 const connection=new URL(process.env.TEST_DATABASE_URL);connection.searchParams.set('options',`-c search_path=${schema}`);process.env.DATABASE_URL=connection.href;
 process.env.GITHUB_CLIENT_ID='test-client';process.env.GITHUB_CLIENT_SECRET='mock-never-transmitted';process.env.GITHUB_REDIRECT_URI='http://localhost:3000/api/auth/github/callback';
 const {database}=await import('../lib/db.ts');const {beginGithub,consumeGithub,exchangeGithub,resolveGithub}=await import('../lib/auth/github.ts');
 const {tokenHash,createSession,findSession}=await import('../lib/auth/sessions.ts');
 try{
  const returnTo='/dashboard/'+randomUUID()+'/private/workspace?=events';
  const flow=await beginGithub('register',returnTo);const url=new URL(flow.url);
  assert.equal(url.origin,'https://github.com');assert.equal(url.searchParams.get('scope'),'user:email');assert.equal(url.searchParams.get('code_challenge_method'),'S256');
  const stored=(await database().query('SELECT * FROM pollybase_oauth_transactions')).rows[0];
  assert.equal(stored.state_hash,tokenHash(url.searchParams.get('state')));assert.notEqual(stored.browser_hash,flow.browser);assert.equal(url.searchParams.get('code_challenge'),createHash('sha256').update(stored.verifier).digest('base64url'));
  await assert.rejects(consumeGithub(url.searchParams.get('state'),'a'.repeat(64)));
  const raced=await Promise.allSettled([consumeGithub(url.searchParams.get('state'),flow.browser),consumeGithub(url.searchParams.get('state'),flow.browser)]);assert.equal(raced.filter(result=>result.status==='fulfilled').length,1);
  const transaction=raced.find(result=>result.status==='fulfilled').value;assert.equal(transaction.return_to,returnTo);
  const expired=await beginGithub('login');await database().query("UPDATE pollybase_oauth_transactions SET expires_at=now()-interval '1 second'");await assert.rejects(consumeGithub(new URL(expired.url).searchParams.get('state'),expired.browser));
  let exchanges=0;t.mock.method(globalThis,'fetch',async(input,options)=>{
   const request=new URL(String(input));assert.equal(options.redirect,'error');
   if(request.hostname==='github.com'){exchanges++;assert.equal(options.body.get('code_verifier'),transaction.verifier);assert.equal(options.body.get('client_secret'),'mock-never-transmitted');return Response.json({access_token:'mock-access-token',token_type:'bearer'})}
   assert.equal(request.hostname,'api.github.com');assert.equal(options.headers.Authorization,'Bearer mock-access-token');
   if(request.pathname==='/user')return Response.json({id:54321,login:'private-fixture',name:'Alex Morgan'});
   if(request.pathname==='/user/emails')return Response.json([{email:'fixture@example.invalid',verified:true,primary:true}]);
   throw Error('Unexpected external request');
  });
  const identity=await exchangeGithub('mock-code',transaction.verifier);assert.equal(exchanges,1);
  const user=await resolveGithub(identity,transaction);assert.ok(user);assert.equal(await resolveGithub({...identity,email:'changed@example.invalid'},{...transaction,intent:'login'}),user);
  const session=await createSession(database(),user);assert.equal((await findSession(session.token)).email,'fixture@example.invalid');assert.equal((await findSession(session.token)).goalAnswered,false);
  assert.equal((await database().query('SELECT count(*)::int AS count FROM pollybase_users')).rows[0].count,1);
  await assert.rejects(resolveGithub({...identity,subject:'9999'},transaction),error=>error.status===409);
  await assert.rejects(resolveGithub({...identity,subject:'7777',email:'new@example.invalid'},{...transaction,intent:'login'}),error=>error.status===404);
  const existing=randomUUID();await database().query("INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,'existing@example.invalid','fixture')",[existing]);
  const unlinked={...identity,subject:'8888',email:'existing@example.invalid'};
  await assert.rejects(resolveGithub(unlinked,transaction),error=>error.status===409);
  const linking={...transaction,intent:'link',link_user:existing,link_session_hash:tokenHash('b'.repeat(64))};assert.equal(await resolveGithub(unlinked,linking),existing);
  await assert.rejects(resolveGithub(identity,linking),error=>error.status===409);
  assert.equal((await database().query("SELECT count(*)::int AS count FROM pollybase_oauth_identities")).rows[0].count,2);
  await database().query('UPDATE pollybase_users SET github_link_version=github_link_version+1 WHERE id=$1',[existing]);
  await assert.rejects(resolveGithub(unlinked,linking),error=>error.status===409);

 }finally{await database().end();await admin.query(`DROP SCHEMA "${schema}" CASCADE`);await admin.end()}
});
