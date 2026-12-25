const {Client}=require('pg');
const {randomUUID,randomBytes,createHash}=require('crypto');
const assert=require('assert/strict');
require('@next/env').loadEnvConfig(process.cwd(),true);

(async()=>{
 const url=new URL(process.env.DATABASE_URL);
 if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Disposable local fixtures only');
 const db=new Client({connectionString:url.href});await db.connect();
 const user=randomUUID(),cid=randomUUID(),database=randomUUID();
 const token=randomBytes(32).toString('hex'),hash=createHash('sha256').update(token).digest('hex');
 async function api(action,body){
  const response=await fetch(`http://localhost:3000/api/clusters/${cid}/${action}`,{
   method:body?'PATCH':'GET',headers:{cookie:`pollybase_session=${token}`,origin:'http://localhost:3000','content-type':'application/json'},
   body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)
  });
  return {status:response.status,data:await response.json(),retry:response.headers.get('retry-after')};
 }
 try{
  await db.query("INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,'fixture')",[user,user+'@example.invalid']);
  await db.query("INSERT INTO pollybase_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '5 minutes')",[hash,user]);
  await db.query("INSERT INTO pollybase_clusters(id,user_id,name,plan,password_hash,topology,audience) VALUES($1,$2,'compute-http','Developer','fixture','Custom','Personal')",[cid,user]);
  const settings=await api('settings');assert.equal(settings.status,200);
  assert.equal(settings.data.infrastructure.computeReady,true);
  assert.equal(settings.data.infrastructure.compute.name,'Starter Edge');
  assert.equal(settings.data.infrastructure.compute.maxConcurrentRequests,2);
  assert.equal((await api('settings',{requestedInfrastructureTier:'dedicated_core'})).status,200);
  await db.query("INSERT INTO pollybase_compute_leases(cluster_id,expires_at) SELECT $1,now()+interval '60 seconds' FROM generate_series(1,2)",[cid]);
  const busy=await api(`managed-databases/${database}/records`);
  assert.equal(busy.status,429);assert.equal(busy.retry,'1');assert.match(busy.data.error,/compute concurrency limit/);
  // Metadata/settings must remain accessible to inspect or recover capacity.
  const availableSettings=await api('settings');assert.equal(availableSettings.status,200);
  assert.equal(availableSettings.data.infrastructure.tier,'starter_edge');
  assert.equal(availableSettings.data.infrastructure.compute.maxConcurrentRequests,2);
  await db.query("UPDATE pollybase_compute_leases SET expires_at=now()-interval '1 second' WHERE cluster_id=$1",[cid]);
  const admitted=await api(`managed-databases/${database}/records`);
  assert.equal(admitted.status,404); // Now admitted; the intentionally absent database is rejected.
  assert.equal(Number((await db.query('SELECT count(*) FROM pollybase_compute_leases WHERE cluster_id=$1',[cid])).rows[0].count),0);
  console.log('PASS local app HTTP active compute, unchanged upgrade entitlement, saturated 429, accessible settings, expired-slot recovery and automatic release');
 }finally{await db.query('DELETE FROM pollybase_users WHERE id=$1',[user]);await db.end();}
})().catch(error=>{console.error(error.message);process.exitCode=1});
