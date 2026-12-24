import assert from 'node:assert/strict';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {Client} from 'pg';
import {request as httpRequest} from 'node:http';
if(!process.env.TEST_DATABASE_URL || !process.env.TEST_APP_URL)throw Error('Set TEST_DATABASE_URL and TEST_APP_URL for disposable-account integration checks.');
const origin=new URL(process.env.TEST_APP_URL).origin;
assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
const db=new Client({connectionString:process.env.TEST_DATABASE_URL,connectionTimeoutMillis:15000});await db.connect();
const owner=randomUUID(),other=randomUUID(),cid=randomUUID(),otherCid=randomUUID(),session=randomBytes(32).toString('hex');
const digest=value=>createHash('sha256').update(value).digest('hex');
const readKey='pb_dev_'+randomBytes(32).toString('hex'),writeKey='pb_dev_'+randomBytes(32).toString('hex'),foreignKey='pb_dev_'+randomBytes(32).toString('hex');
const cookie='pollybase_session='+session;
const reference='pb-'+cid.replaceAll('-',''),host=reference+'.localhost:3000';
const request=async(path,{method='GET',body,headers={},...options}={})=>{
 if(headers.host) return new Promise((resolve,reject)=>{
  const encoded=body?JSON.stringify(body):undefined;
  const req=httpRequest(origin+path,{method,headers:{...(body?{'content-type':'application/json','content-length':Buffer.byteLength(encoded)}:{}),...headers}},response=>{
   let text='';response.setEncoding('utf8');response.on('data',chunk=>text+=chunk);response.on('end',()=>{let data;try{data=JSON.parse(text)}catch{data={text:text.slice(0,400)}}resolve({status:response.statusCode,data,text})});
  });req.setTimeout(90000,()=>req.destroy(Error('Gateway request timed out')));req.on('error',reject);req.end(encoded);
 });
 const response=await fetch(origin+path,{method,headers:{...(body?{'content-type':'application/json'}:{}),...headers},body:body?JSON.stringify(body):undefined,redirect:'manual',signal:AbortSignal.timeout(90000),...options});
 const text=await response.text();let data;try{data=JSON.parse(text)}catch{data={text:text.slice(0,400)}}return {status:response.status,data,text};
};
try{
 for(const user of [owner,other]){
  await db.query("INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,'disposable-integration-user')",[user,user+'@example.invalid']);
  await db.query("INSERT INTO pollybase_profiles(user_id,first_name,last_name) VALUES($1,'Gateway','Check')",[user]);
 }
 await db.query('INSERT INTO pollybase_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval \'10 minutes\')',[digest(session),owner]);
 for(const [id,user] of [[cid,owner],[otherCid,other]])await db.query("INSERT INTO pollybase_clusters(id,user_id,name,plan,plan_status,password_hash,topology,audience) VALUES($1,$2,$3,'Developer','active','fixture','Mirrored','individual')",[id,user,'check-'+id.slice(0,8)]);
 for(const [key,id,user,scopes] of [[readKey,cid,owner,['gateway:read']],[writeKey,cid,owner,['gateway:write']],[foreignKey,otherCid,other,['gateway:read']]])await db.query("INSERT INTO pollybase_cluster_api_keys(cluster_id,user_id,name,environment,prefix,token_hash,scopes) VALUES($1,$2,'integration','development',$3,$4,$5)",[id,user,key.slice(0,15),digest(key),scopes]);
 assert.equal((await db.query('SELECT endpoint_ref FROM pollybase_clusters WHERE id=$1',[cid])).rows[0].endpoint_ref,reference);
 await db.query('UPDATE pollybase_clusters SET name=$2 WHERE id=$1',[cid,'renamed-'+cid.slice(0,8)]);
 let result=await request('/api/clusters/'+cid+'/endpoint',{headers:{cookie}});assert.equal(result.status,200,JSON.stringify(result.data));assert.equal(result.data.endpoint,'http://'+host);
 assert.equal((await request('/api/clusters/'+otherCid+'/endpoint',{headers:{cookie}})).status,404);
 assert.equal((await request('/api/clusters/'+cid+'/endpoint')).status,401);
 console.log('PASS: Endpoint references persist in PostgreSQL, survive rename, and descriptor access is owner-only.');
 const gateway=(path,opts={})=>request(path,{...opts,headers:{host,...opts.headers}});
 assert.equal((await gateway('/')).status,401);
 assert.equal((await gateway('/',{headers:{cookie}})).status,401);
 const auth={authorization:'Bearer '+readKey};
 result=await gateway('/',{headers:auth});assert.equal(result.status,200,JSON.stringify(result.data));assert.equal(result.data.clusterId,cid);
 assert.equal((await gateway('/',{headers:{authorization:'Bearer '+foreignKey}})).status,403);
 assert.equal((await gateway('/',{headers:{authorization:'Bearer '+writeKey}})).status,403);
 assert.equal((await gateway('/v1/tables',{headers:auth})).status,200);
 assert.equal((await gateway('/v1/insert',{method:'POST',headers:auth,body:{table:'orders',row:{id:1}}})).status,403);
 assert.equal((await gateway('/v1/select',{method:'POST',headers:{authorization:'Bearer '+writeKey},body:{table:'orders'}})).status,403);
 result=await gateway('/v1/databases',{headers:auth});assert.equal(result.status,200,JSON.stringify(result.data));assert.deepEqual(result.data.databases,[]);
 assert.equal((await gateway('/v1/collections',{headers:auth})).status,200);
 assert.equal((await gateway('/dashboard/'+owner+'/account',{headers:auth})).status,403);
 assert.equal((await request('/api/gateway/'+reference,{headers:auth})).status,200);
 result=await gateway('/v1/query',{method:'POST',headers:auth,body:{databaseId:'invalid',sql:'SELECT * FROM public.items'}});assert.equal(result.status,400,JSON.stringify(result.data));
 assert.equal((await gateway('/v1/query',{method:'POST',headers:{...auth,origin:'https://attacker.invalid','sec-fetch-site':'cross-site'},body:{}})).status,403);
 assert.equal((await gateway('/v1/query',{method:'POST',headers:{authorization:'Bearer '+writeKey},body:{}})).status,403);
 await db.query('UPDATE pollybase_cluster_api_keys SET revoked_at=now() WHERE token_hash=$1',[digest(readKey)]);
 assert.equal((await gateway('/',{headers:auth})).status,401);
 console.log('PASS: Subdomain routing and gateway fallback work; session-only, foreign-cluster, missing-scope, revoked-key and cross-origin requests are rejected.');
 const settings={theme:'dark',tint:72,contrast:63,brightness:84,layerContrast:41,sidebar:'Open',shortcuts:{search:false}};
 result=await request('/api/account/preferences',{method:'PUT',headers:{cookie,origin},body:settings});assert.equal(result.status,200,JSON.stringify(result.data));
 assert.deepEqual((await db.query('SELECT settings FROM pollybase_account_preferences WHERE user_id=$1',[owner])).rows[0].settings,settings);
 result=await request('/api/account',{headers:{cookie}});assert.equal(result.status,200);assert.deepEqual(result.data.settings,settings);
 assert.equal((await db.query('SELECT count(*)::int AS n FROM pollybase_account_preferences WHERE user_id=$1',[other])).rows[0].n,0);
 assert.equal((await request('/api/account/preferences',{method:'PUT',headers:{cookie,origin},body:{...settings,tint:101}})).status,400);
 await db.query('INSERT INTO pollybase_onboarding_goals(user_id,skipped) VALUES($1,true)',[owner]);await db.query('INSERT INTO pollybase_onboarding_sources(user_id,skipped) VALUES($1,true)',[owner]);await db.query("INSERT INTO pollybase_user_plans(user_id,plan,billing) VALUES($1,'developer','monthly')",[owner]);
 result=await request('/dashboard/'+owner+'/account');assert.equal(result.status,307);
 result=await request('/dashboard/'+owner+'/account',{headers:{cookie}});assert.equal(result.status,200,JSON.stringify(result.data));assert.ok(result.text.includes('--dashboard-surface:rgb('));assert.ok(result.text.includes('data-sidebar-behavior="Open"'));assert.ok(result.text.includes('id="sidebar-behavior"'));assert.ok(result.text.includes('Verify your identity')||result.text.includes('Profile information'));
 console.log('PASS: Appearance settings persist and reload from PostgreSQL; SSR uses the saved colors/sidebar state, and invalid values are rejected.');
}finally{await db.query('DELETE FROM pollybase_users WHERE id=ANY($1::uuid[])',[[owner,other]]);await db.end()}
