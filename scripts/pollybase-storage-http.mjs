import assert from 'node:assert/strict';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {Client} from 'pg';
if(!process.env.TEST_DATABASE_URL||!process.env.TEST_APP_URL)throw Error('Set TEST_DATABASE_URL and TEST_APP_URL for disposable-account integration checks.');
const origin=new URL(process.env.TEST_APP_URL).origin;assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
const db=new Client({connectionString:process.env.TEST_DATABASE_URL,connectionTimeoutMillis:15000});await db.connect();
const owner=randomUUID(),other=randomUUID(),cid=randomUUID(),otherCid=randomUUID(),session=randomBytes(32).toString('hex'),otherSession=randomBytes(32).toString('hex');
const hash=value=>createHash('sha256').update(value).digest('hex'),cookie='pollybase_session='+session,otherCookie='pollybase_session='+otherSession;
const request=async(path,{method='GET',body,session=cookie,headers={}}={})=>{
 const response=await fetch(origin+path,{method,headers:{...(session?{cookie:session}:{}),...(['GET','HEAD'].includes(method)?{}:{origin,'content-type':'application/json'}),...headers},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(90000),redirect:'manual'});
 const text=await response.text();let data;try{data=JSON.parse(text)}catch{data={text:text.slice(0,250)}}return{status:response.status,data,text};
};
const base='/api/clusters/'+cid,managed=base+'/managed-databases';
try{
 for(const [user,token] of [[owner,session],[other,otherSession]]){
  await db.query("INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,'disposable-storage-fixture')",[user,user+'@example.invalid']);
  await db.query("INSERT INTO pollybase_profiles(user_id,first_name,last_name) VALUES($1,'Storage','Check')",[user]);
  await db.query("INSERT INTO pollybase_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '10 minutes')",[hash(token),user]);
  await db.query("INSERT INTO pollybase_subscriptions(user_id,plan,database_limit) VALUES($1,'Developer',10)",[user]);
 }
 for(const [cluster,user] of [[cid,owner],[otherCid,other]])await db.query("INSERT INTO pollybase_clusters(id,user_id,name,plan,plan_status,password_hash,topology,audience) VALUES($1,$2,'storage-check','Developer','active','fixture','Mirrored','individual')",[cluster,user]);
 await db.query("INSERT INTO pollybase_backup_jobs(id,cluster_id,user_id,kind,state,name,source_id,selections,bytes,storage_kind) VALUES($1,$2,$3,'backup','ready','usage fixture','fixture','[]',100000000,'managed')",[randomUUID(),cid,owner]);
 for(const [plan,gb] of [['Pro',3],['Business Basic',6],['Business Pro',12],['Enterprise',24],['Developer',1.5]]){
  await db.query('UPDATE pollybase_subscriptions SET plan=$2 WHERE user_id=$1',[owner,plan]);
  const quota=await request(managed);
  assert.equal(quota.status,200);
  assert.equal(quota.data.limitBytes,gb*1e9,plan);
  assert.equal(quota.data.availableBytes,gb*1e9-100000000,plan);
 }
 let result=await request(managed);assert.equal(result.status,200,JSON.stringify(result.data));assert.equal(result.data.limitBytes,1500000000);assert.equal(result.data.backupUsedBytes,100000000);assert.equal(result.data.availableBytes,1400000000);
 assert.equal((await request(managed,{session:otherCookie})).status,404);assert.equal((await request(managed,{session:null})).status,401);
 assert.equal((await request(managed,{method:'POST',body:{name:'too-large',capacityBytes:1401000000}})).status,409);
 result=await request(managed,{method:'POST',body:{name:'my-pollydb',capacityBytes:1400000000}});assert.equal(result.status,201,JSON.stringify(result.data));const databaseId=result.data.id;assert.equal(result.data.state,'ready');
 result=await request(managed);assert.equal(result.data.availableBytes,0);assert.equal(result.data.databaseAllocatedBytes,1400000000);
 result=await request(base+'/backups');assert.equal(result.status,200,JSON.stringify(result.data));assert.equal(result.data.managedStorageLimitBytes,100000000);assert.equal(result.data.managedStorageUsedBytes,100000000);
 console.log('PASS: Developer 1.5 GB minus 100 MB backups allows exactly 1,400 MB, and the saved database allocation reduces backup capacity atomically.');
 const records=managed+'/'+databaseId+'/records';
 const telemetry=async()=>(await request(base+'/databases')).data.databases.find(row=>row.id===databaseId).telemetry;
 assert.equal((await telemetry()).queryCalls,0);
 result=await request(records+'/customer_1',{method:'PUT',body:{document:{name:'Ada',active:true}}});assert.equal(result.status,200,JSON.stringify(result.data));
 result=await request(records+'/customer_1');assert.deepEqual(result.data.document,{name:'Ada',active:true});
 result=await request(records+'/customer_1',{method:'PUT',body:{document:{name:'Updated'}}});assert.equal(result.status,200);
 const meter=await db.query("SELECT m.used_bytes,(SELECT coalesce(sum(octet_length(record_key)+octet_length(document::text)),0)::bigint FROM pollybase_managed_records WHERE database_id=m.id) AS actual FROM pollybase_managed_databases m WHERE m.id=$1",[databaseId]);assert.equal(meter.rows[0].used_bytes,meter.rows[0].actual,'Upsert double-counted the storage');
 assert.equal((await request(records+'/customer_1',{session:otherCookie})).status,404);
 const query=async(sql)=>request(base+'/databases/'+databaseId+'/explore',{method:'POST',body:{SQL:sql}});
 result=await query('SELECT * FROM public.records');assert.equal(result.status,200,JSON.stringify(result.data));assert.ok(result.data.rows.some(row=>row[0]==='customer_1'));
 result=await request(base+'/databases/'+databaseId+'/explore',{method:'POST',body:{Schema:'public',Table:'records',Page:0}});assert.equal(result.status,200,JSON.stringify(result.data));assert.equal(result.data.table.name,'records');
 assert.equal((await query('SELECT * FROM public.pollybase_sessions')).status,400);
 assert.equal((await query('DELETE FROM public.records')).status,400);
 result=await request(base+'/databases');assert.equal(result.status,200);const saved=result.data.databases.find(item=>item.id===databaseId);assert.equal(saved.adapter,'pollybase');assert.equal(String(saved.capacityBytes),meter.rows[0].used_bytes);assert.equal(saved.host,'pollydb');assert.ok(!JSON.stringify(saved).includes('credentials'));
 console.log('PASS: Records persist in PollyDB, updates meter exact bytes, Data Workspace reads work, and SQL cannot select service tables or execute writes.');
 const key='pb_dev_'+randomBytes(32).toString('hex');await db.query("INSERT INTO pollybase_cluster_api_keys(cluster_id,user_id,name,environment,prefix,token_hash,scopes) VALUES($1,$2,'storage API test','development',$3,$4,ARRAY['gateway:read','gateway:write'])",[cid,owner,key.slice(0,15),hash(key)]);
 const reference='pb-'+cid.replaceAll('-','');
 // Same-origin headers retain normal CSRF validation while bearer scopes are checked by Go.
 const gateway='/api/gateway/'+reference;
 if(process.env.TEST_LOCAL_SDK==='1'){
  const {createClient}=await import('../sdk/javascript/index.js');
  const client=createClient(origin+gateway,key);
  const tables=await client.tables();
  assert.ok(tables.some(t=>t.databaseId===databaseId&&t.name==='records'&&t.kind==='pollydb'));
  const records=client.from('records');
  const row={key:'sdk-record',document:{via:'sdk'}};
  assert.equal((await records.insert(row)).saved,true);
  await assert.rejects(records.insert(row),e=>e.status===409);
  const read=await records.select('*');
  assert.ok(read.rows.some(r=>r.key===row.key&&JSON.parse(r.document).via==='sdk'));
  await assert.rejects(client.from('records',{databaseId:otherCid}).select(),e=>e.status===404);
  console.log('PASS: Local SDK discovery, insert, duplicate rejection, select, and target isolation.');
 }
 result=await request(gateway+'/v1/databases/'+databaseId+'/records/api_key_record',{method:'PUT',session:null,headers:{authorization:'Bearer '+key},body:{document:{via:'gateway'}}});assert.equal(result.status,200,JSON.stringify(result.data));
 result=await request(gateway+'/v1/query',{method:'POST',session:null,headers:{authorization:'Bearer '+key},body:{databaseId,sql:'SELECT * FROM public.records'}});assert.equal(result.status,200,JSON.stringify(result.data));
 assert.equal((await request('/api/clusters/'+otherCid+'/managed-databases/'+databaseId+'/records',{session:otherCookie})).status,404);
 console.log('PASS: Cluster API keys can query and write native records through the general gateway with tenant isolation.');
 const expected=process.env.TEST_LOCAL_SDK==='1'?9:7;
 assert.equal((await telemetry()).queryCalls,expected);
 const reads=await Promise.all(Array.from({length:8},()=>request(records)));
 assert.ok(reads.every(r=>r.status===200));
 const metrics=await telemetry();
 assert.equal(metrics.source,'pollydb:'+databaseId);
 assert.equal(metrics.queryCalls,expected+8);
 assert.equal(metrics.samples.at(-1).queryCalls,metrics.queryCalls);
 console.log('PASS: Persistent query counts include concurrent reads and exclude rejected operations and dashboard refreshes.');
 result=await request('/api/clusters/'+otherCid+'/managed-databases',{method:'POST',session:otherCookie,body:{name:'small-db',capacityBytes:1000000}});assert.equal(result.status,201,JSON.stringify(result.data));const smallId=result.data.id,small='/api/clusters/'+otherCid+'/managed-databases/'+smallId+'/records';
 const attempts=await Promise.all(['one','two'].map(key=>request(small+'/'+key,{method:'PUT',session:otherCookie,body:{document:{payload:'x'.repeat(600000)}}})));
 assert.deepEqual(attempts.map(item=>item.status).sort(),[200,413]);
 const stored=await db.query('SELECT used_bytes,capacity_bytes FROM pollybase_managed_databases WHERE id=$1',[smallId]);assert.ok(Number(stored.rows[0].used_bytes)<=Number(stored.rows[0].capacity_bytes));
 const successful=attempts[0].status===200?'one':'two';assert.equal((await request(small+'/'+successful,{method:'DELETE',session:otherCookie})).status,200);
 assert.equal((await db.query('SELECT used_bytes::int AS n FROM pollybase_managed_databases WHERE id=$1',[smallId])).rows[0].n,0);
 const allocations=await Promise.all(['a','b'].map(suffix=>request('/api/clusters/'+otherCid+'/managed-databases',{method:'POST',session:otherCookie,body:{name:'concurrent-'+suffix,capacityBytes:1200000000}})));
 assert.deepEqual(allocations.map(item=>item.status).sort(),[201,409],'Concurrent allocations exceeded the shared account budget');
 result=await request(base+'/databases/'+databaseId,{method:'DELETE'});assert.equal(result.status,200,JSON.stringify(result.data));assert.equal((await request(managed)).data.availableBytes,1400000000);
 assert.equal((await db.query('SELECT count(*)::int AS n FROM pollybase_managed_records WHERE database_id=$1',[databaseId])).rows[0].n,0);
 console.log('PASS: Concurrent writes and allocations cannot exceed their budgets; record and database deletion release the appropriate storage.');
 await db.query('INSERT INTO pollybase_onboarding_goals(user_id,skipped) VALUES($1,true)',[owner]);await db.query('INSERT INTO pollybase_onboarding_sources(user_id,skipped) VALUES($1,true)',[owner]);await db.query("INSERT INTO pollybase_user_plans(user_id,plan,billing) VALUES($1,'developer','monthly')",[owner]);
 result=await request('/dashboard/'+owner+'/storage-check/workspace?view=connect');assert.equal(result.status,200,JSON.stringify(result.data));for(const icon of ['postgresql','neon','supabase','mongodb'])assert.ok(result.text.includes('/providers/'+icon+'.svg'));assert.ok(result.text.includes('pollybase-symbol-transparent.png'));assert.ok(result.text.includes('PollyDB'));
 result=await request('/dashboard/'+owner+'/storage-check/workspace?view=connect&provider=pollybase');assert.equal(result.status,200);assert.ok(result.text.includes('2. Pollybase database'));assert.ok(result.text.includes('Loading shared storage allowance'));
 console.log('PASS: Connect page compiles with all provider logos and the Pollybase choice.');
}finally{await db.query('DELETE FROM pollybase_users WHERE id=ANY($1::uuid[])',[[owner,other]]);await db.end()}
