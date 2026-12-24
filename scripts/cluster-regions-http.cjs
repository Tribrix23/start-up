const {Client}=require('pg'),{randomUUID,randomBytes,createHash}=require('crypto'),assert=require('assert/strict');
require('@next/env').loadEnvConfig(process.cwd(),true);
(async()=>{
 const u=new URL(process.env.DATABASE_URL);if(!['localhost','127.0.0.1','[::1]'].includes(u.hostname))throw Error('Local fixtures only');
 const db=new Client({connectionString:u.href});await db.connect();const user=randomUUID(),token=randomBytes(32).toString('hex'),hash=createHash('sha256').update(token).digest('hex');
 const api=async(path,body)=>{const r=await fetch('http://localhost:3000/api/'+path,{method:body?'POST':'GET',headers:{cookie:'pollybase_session='+token,origin:'http://localhost:3000','content-type':'application/json'},body:body?JSON.stringify(body):undefined});return{status:r.status,data:await r.json()}};
 const input=region=>({name:'region-'+randomUUID().slice(0,8),plan:'Developer',password:'fixture-password-long',topology:'Custom',audience:'Personal',region});
 try{
  await db.query("INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,'fixture')",[user,user+'@example.invalid']);
  await db.query("INSERT INTO pollybase_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '5 minutes')",[hash,user]);
  const info=await api('regions');assert.equal(info.status,200);assert.ok(info.data.defaultRegion);assert.equal(info.data.regions.length,1);assert.equal(info.data.canChoose,true);
  assert.equal((await api('clusters',input(info.data.defaultRegion))).status,201);
  const auto=await api('clusters',input('auto'));assert.equal(auto.status,201,JSON.stringify(auto.data));const cid=auto.data.cluster.id;
  assert.equal((await db.query('SELECT region FROM pollybase_clusters WHERE id=$1',[cid])).rows[0].region,info.data.defaultRegion);
  const budget=await api(`clusters/${cid}/managed-databases`);assert.equal(budget.data.region,info.data.defaultRegion);
  const partition=await api(`clusters/${cid}/managed-databases`,{name:'region-partition',capacityBytes:1000000});assert.equal(partition.status,201,JSON.stringify(partition.data));
  assert.equal((await db.query('SELECT region FROM pollybase_database_connections WHERE id=$1',[partition.data.id])).rows[0].region,info.data.defaultRegion);
  await db.query("INSERT INTO pollybase_subscriptions(user_id,plan,status) VALUES($1,'Pro','active')",[user]);
  assert.equal((await api('regions')).data.canChoose,true);
  assert.equal((await api('clusters',input(info.data.defaultRegion))).status,201);
  assert.equal((await api('clusters',input('eu-west-1'))).status,400);
  await db.query("UPDATE pollybase_subscriptions SET status='canceled' WHERE user_id=$1",[user]);
  assert.equal((await api('regions')).data.canChoose,true);
  console.log('PASS discovered region catalog, Auto default, all-plan explicit selection, unsupported region rejection and persisted partition inheritance');
 }finally{await db.query('DELETE FROM pollybase_users WHERE id=$1',[user]);await db.end()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
