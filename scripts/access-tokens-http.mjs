import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
if(!process.env.TEST_DATABASE_URL)throw Error('Set TEST_DATABASE_URL');process.env.DATABASE_URL=process.env.TEST_DATABASE_URL;
const {database}=await import('../lib/db.ts');const {createSession,tokenHash}=await import('../lib/auth/sessions.ts');
const ids=[randomUUID(),randomUUID()],cookies=[];const base='http://localhost:3000';
async function call(method,body,cookie){return fetch(base+'/api/access-tokens',{method,headers:{Origin:base,'Content-Type':'application/json',Cookie:cookie},body:body?JSON.stringify(body):undefined});}
try{for(const id of ids){await database().query("INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,'unused')",[id,id+'@example.invalid']);await database().query("INSERT INTO pollybase_profiles(user_id,first_name,last_name) VALUES($1,'Test','Token')",[id]);cookies.push('pollybase_session='+(await createSession(database(),id)).token);}
assert.equal((await call('POST',{name:'bad',days:30,scopes:['everything']},cookies[0])).status,400);
const created=await call('POST',{name:'ci',days:30,scopes:['clusters:read']},cookies[0]);assert.equal(created.status,201,await created.clone().text());const {token}=await created.json();assert.match(token,/^pb_pat_[a-f0-9]{64}$/);
const stored=(await database().query('SELECT * FROM pollybase_access_tokens WHERE user_id=$1',[ids[0]])).rows[0];assert.equal(stored.token_hash,tokenHash(token));assert.notEqual(stored.token_hash,token);
const bearer=()=>fetch(base+'/api/clusters',{headers:{Authorization:'Bearer '+token}});assert.equal((await bearer()).status,200);assert.equal((await fetch(base+'/api/clusters',{method:'POST',headers:{Origin:base,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}'})).status,403);
const list=await (await call('GET',undefined,cookies[0])).json();assert.equal(list.tokens.length,1);assert.equal(list.tokens[0].token_hash,undefined);assert.equal((await (await call('GET',undefined,cookies[1])).json()).tokens.length,0);
assert.equal((await call('DELETE',{id:stored.id},cookies[1])).status,404);assert.equal((await call('DELETE',{id:stored.id},cookies[0])).status,200);assert.equal((await (await call('GET',undefined,cookies[0])).json()).tokens.length,0);
assert.equal((await bearer()).status,401);
console.log('PASS: token persistence, hashing, scope validation, owner isolation, secret redaction and revocation.');
}finally{await database().query('DELETE FROM pollybase_users WHERE id=ANY($1::uuid[])',[ids]);await database().query('DELETE FROM pollybase_login_limits WHERE id=ANY($1::text[])',[ids.map(id=>'mfa:'+id)]);await database().end();}
