// Local-only fixtures. Existing accounts and their subscriptions are untouched.
const {Client}=require('pg'),{randomUUID,randomBytes,createHash}=require('crypto'),assert=require('assert/strict');
require('@next/env').loadEnvConfig(process.cwd(),true);
(async()=>{
 const url=new URL(process.env.DATABASE_URL);
 if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Local test database required');
 const db=new Client({connectionString:url.href});await db.connect();
 const user=randomUUID(),cid=randomUUID(),cid2=randomUUID(),did=randomUUID(),did2=randomUUID();
 const token=randomBytes(32).toString('hex'),hash=createHash('sha256').update(token).digest('hex');
 async function call(cluster,path,method='GET',body){
  const r=await fetch('http://localhost:3000/api/clusters/'+cluster+path,{method,headers:{cookie:'pollybase_session='+token,origin:'http://localhost:3000','content-type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
  return {status:r.status,data:await r.json()};
 }
 try{
  await db.query("INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,'fixture')",[user,user+'@example.invalid']);
  await db.query("INSERT INTO pollybase_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '5 minutes')",[hash,user]);
  await db.query("INSERT INTO pollybase_subscriptions(user_id,plan,status) VALUES($1,'Pro','active')",[user]);
  for(const [cluster,database,name,size] of [[cid,did,'orders',2000000000],[cid2,did2,'notes',500000000]]){
   await db.query("INSERT INTO pollybase_clusters(id,user_id,name,plan,password_hash,topology,audience) VALUES($1,$2,$3,'Developer','fixture','Custom','Personal')",[cluster,user,'partition-'+cluster.slice(0,8)]);
   await db.query("INSERT INTO pollybase_database_connections(id,cluster_id,user_id,name,adapter,host,database_name,credentials,server_version,capacity_bytes) VALUES($1,$2,$3,$4,'pollybase','pollydb','fixture',''::bytea,'fixture',$5)",[database,cluster,user,name,size]);
   await db.query("INSERT INTO pollybase_managed_databases(id,cluster_id,user_id,name,capacity_bytes,state,connection_id) VALUES($1,$2,$3,$4,$5,'ready',$1)",[database,cluster,user,name,size]);
  }
  const path='/managed-databases/'+did+'/records/a';
  assert.equal((await call(cid,path,'PUT',{document:{text:'retained'}})).status,200);
  let info=(await call(cid,'/settings')).data.infrastructure;
  assert.equal(info.partitions.length,2);assert.deepEqual(info.partitions.map(p=>p.label),['Partition 1','Partition 2']);
  assert.equal(info.storageFrozen,false);assert.equal(info.accountStorage.availableBytes,'500000000');
  await db.query("UPDATE pollybase_subscriptions SET plan='Developer' WHERE user_id=$1",[user]);
  assert.equal((await call(cid,'/settings')).data.infrastructure.storageFrozen,true);
  assert.equal((await call(cid,path)).status,423);
  assert.equal((await call(cid,path,'PUT',{document:{changed:true}})).status,423);
  assert.equal((await call(cid,'/databases/'+did+'/explore','POST',{sql:'SELECT * FROM public.records'})).status,423);
  assert.equal((await call(cid,'/settings','PATCH',{storage:{databaseId:did,capacityBytes:1000000000}})).status,200);
  assert.equal((await call(cid,'/settings')).data.infrastructure.storageFrozen,false);
  let record=await call(cid,path);assert.equal(record.status,200);assert.equal(record.data.document.text,'retained');
  await db.query("UPDATE pollybase_subscriptions SET status='canceled' WHERE user_id=$1",[user]);
  assert.equal((await call(cid,path)).status,423);
  // Deleting a record remains available to recover quota, even while frozen.
  assert.equal((await call(cid,path,'DELETE')).status,200);
  await db.query("UPDATE pollybase_subscriptions SET plan='Pro',status='active' WHERE user_id=$1",[user]);
  assert.equal((await call(cid,'/settings')).data.infrastructure.storageFrozen,false);
  console.log('PASS account partition labels, cross-cluster inventory, downgrade/cancellation freeze, blocked reads/writes/queries, resize recovery, data retention and quota-recovery deletion');
 }finally{await db.query('DELETE FROM pollybase_users WHERE id=$1',[user]);await db.end();}
})().catch(e=>{console.error(e.message);process.exitCode=1});

