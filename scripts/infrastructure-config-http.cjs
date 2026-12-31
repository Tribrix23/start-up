// Disposable local fixtures only. This script never changes an existing cluster.
const fs=require('fs'),crypto=require('crypto'),assert=require('assert/strict');
const {Client}=require('pg');
require('@next/env').loadEnvConfig(process.cwd(),true);
(async()=>{
 const url=new URL(process.env.DATABASE_URL);
 if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Local database required');
 const db=new Client({connectionString:url.href});await db.connect();
 const cid=crypto.randomUUID(),did=crypto.randomUUID(),token=crypto.randomBytes(32).toString('hex');
 const hash=crypto.createHash('sha256').update(token).digest('hex');
 let user;
 async function call(body){
  const response=await fetch('http://localhost:3000/api/clusters/'+cid+'/settings',{
   method:body?'PATCH':'GET',headers:{cookie:'pollybase_session='+token,origin:'http://localhost:3000','content-type':'application/json'},
   body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
  return {status:response.status,data:await response.json()};
 }
 try{
  user=(await db.query('SELECT id FROM pollybase_users ORDER BY created_at LIMIT 1')).rows[0]?.id;
  if(!user)throw Error('Local account required');
  await db.query("INSERT INTO pollybase_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '5 minutes')",[hash,user]);
  await db.query("INSERT INTO pollybase_clusters(id,user_id,name,plan,password_hash,topology,audience) VALUES($1,$2,$3,'Developer','fixture','Custom','Personal')",[cid,user,'infra-test-'+cid.slice(0,8)]);
  await db.query("INSERT INTO pollybase_database_connections(id,cluster_id,user_id,name,adapter,host,database_name,credentials,server_version,capacity_bytes) VALUES($1,$2,$3,'resource-test','pollybase','pollydb','fixture',''::bytea,'fixture',2000000)",[did,cid,user]);
  await db.query("INSERT INTO pollybase_managed_databases(id,cluster_id,user_id,name,capacity_bytes,state,connection_id) VALUES($1,$2,$3,'resource-test',2000000,'ready',$1)",[did,cid,user]);
  assert.equal((await call()).data.infrastructure.tier,'starter_edge');
  const budget=(await call()).data.infrastructure.accountStorage;
  assert.ok(budget);
  assert.equal(BigInt(budget.availableBytes),[0n,BigInt(budget.limitBytes)-BigInt(budget.reservedBytes)-BigInt(budget.backupBytes)].reduce((a,b)=>a>b?a:b));
  assert.ok(BigInt(budget.reservedBytes)>=2000000n);

  const allowed=(await call()).data.infrastructure.poolPlanLimit;
  assert.ok(allowed>=2&&allowed<=10);
  assert.equal((await call({poolMaxConnections:allowed+1})).status,400);
  assert.equal((await call({poolMaxConnections:4})).status,200);
  assert.equal((await call()).data.infrastructure.poolMaxConnections,4);
  assert.equal((await call({poolMaxConnections:11})).status,400);
  for(const tier of ['shared_micro','shared_small','shared_medium','dedicated_standard','dedicated_plus','enterprise_scale','custom']){
   const eligible=(await call()).data.infrastructure.eligibleComputeTiers.includes(tier);
   assert.equal((await call({requestedInfrastructureTier:tier})).status,eligible?200:403);
   if(eligible)assert.equal((await call()).data.infrastructure.requestedTier,tier);
  }
  assert.equal((await call({requestedInfrastructureTier:'invalid_tier'})).status,400);
  assert.equal((await call({requestedInfrastructureTier:'shared_micro'})).status,200);
  let data=(await call()).data.infrastructure;
  assert.equal(data.requestedTier,'shared_micro');
  assert.equal(data.tier,'starter_edge');
  assert.equal((await call({requestedInfrastructureTier:''})).status,200);
  async function record(method,key,body){
   const r=await fetch('http://localhost:3000/api/clusters/'+cid+'/managed-databases/'+did+'/records/'+key,{
    method,headers:{cookie:'pollybase_session='+token,origin:'http://localhost:3000','content-type':'application/json'},
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
   assert.equal(r.status,200,await r.text());
  }
  for(const key of ['one','two'])await record('PUT',key,{document:{text:'x'.repeat(600000)}});
  assert.equal((await call({storage:{databaseId:did,capacityBytes:1000000}})).status,409);
  for(const key of ['one','two'])await record('DELETE',key);
  assert.equal((await call({storage:{databaseId:did,capacityBytes:1000000}})).status,200);
  let stored=(await db.query('SELECT capacity_bytes FROM pollybase_managed_databases WHERE id=$1',[did])).rows[0];
  assert.equal(stored.capacity_bytes,'1000000');
  assert.equal((await db.query('SELECT capacity_bytes FROM pollybase_database_connections WHERE id=$1',[did])).rows[0].capacity_bytes,'1000000');
  assert.equal((await call({storage:{databaseId:did,capacityBytes:999999}})).status,400);
  assert.equal((await call({storage:{databaseId:did,capacityBytes:9007199254740991}})).status,409);
  assert.equal((await call({storage:{databaseId:crypto.randomUUID(),capacityBytes:1000000}})).status,404);
  assert.equal((await call()).data.infrastructure.allocatedBytes,'1000000');
  console.log('PASS live HTTP: defaults, persisted pool limits, validation, upgrade requests, unchanged active tier, cancellation, storage resize, quota checks, target ownership');
 }finally{
  await db.query('DELETE FROM pollybase_clusters WHERE id=$1 AND user_id=$2',[cid,user??null]);
  await db.query('DELETE FROM pollybase_sessions WHERE token_hash=$1',[hash]);await db.end();
 }
})().catch(e=>{console.error(e.code||e.message);process.exitCode=1});

