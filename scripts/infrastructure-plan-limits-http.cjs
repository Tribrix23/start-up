const {Client}=require('pg'),{randomUUID,randomBytes,createHash}=require('crypto'),assert=require('assert/strict');
require('@next/env').loadEnvConfig(process.cwd(),true);
(async()=>{
 const u=new URL(process.env.DATABASE_URL);
 if(!['localhost','127.0.0.1','[::1]'].includes(u.hostname))throw Error('Local fixtures only');
 const db=new Client({connectionString:u.href});await db.connect();
 const user=randomUUID(),cid=randomUUID(),token=randomBytes(32).toString('hex'),hash=createHash('sha256').update(token).digest('hex');
 async function api(body){const r=await fetch('http://localhost:3000/api/clusters/'+cid+'/settings',{method:body?'PATCH':'GET',headers:{cookie:'pollybase_session='+token,origin:'http://localhost:3000','content-type':'application/json'},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json()};}
 try {
  await db.query("INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,'fixture')",[user,user+'@example.invalid']);
  await db.query("INSERT INTO pollybase_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '5 minutes')",[hash,user]);
  await db.query("INSERT INTO pollybase_clusters(id,user_id,name,plan,password_hash,topology,audience,provider_pool_max_connections) VALUES($1,$2,'plan-limits-fixture','Developer','fixture','Custom','Personal',10)",[cid,user]);
  assert.equal((await api()).data.infrastructure.poolPlanLimit,2);
  for(const [plan,status,limit] of [['Developer','active',2],['Pro','active',4],['Business Basic','active',6],['Business Pro','active',8],['Enterprise','active',10],['Pro','trialing',4],['Enterprise','canceled',2]]){
   await db.query("INSERT INTO pollybase_subscriptions(user_id,plan,status) VALUES($1,$2,$3) ON CONFLICT(user_id) DO UPDATE SET plan=$2,status=$3",[user,plan,status]);
   await db.query('UPDATE pollybase_clusters SET provider_pool_max_connections=10 WHERE id=$1',[cid]);
   const result=await api();assert.equal(result.status,200);
   assert.equal(result.data.infrastructure.poolPlanLimit,limit);
   assert.equal(result.data.infrastructure.poolMaxConnections,limit);
   assert.equal((await api({poolMaxConnections:limit+1})).status,400);
   assert.equal((await api({poolMaxConnections:limit})).status,200);
   assert.equal((await api()).data.infrastructure.poolMaxConnections,limit);
  }
  console.log('PASS live HTTP plan ceilings, paid/trial/inactive plans, API validation, persistence and downgrade clamping');
 }finally{await db.query('DELETE FROM pollybase_users WHERE id=$1',[user]);await db.end();}
})().catch(e=>{console.error(e.message);process.exitCode=1});

