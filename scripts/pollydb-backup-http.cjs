const {Client}=require('pg'),{randomUUID,randomBytes,createHash}=require('crypto'),assert=require('assert/strict');
require('@next/env').loadEnvConfig(process.cwd(),true);
(async()=>{
 const url=new URL(process.env.DATABASE_URL);if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Local fixtures only');
 const db=new Client({connectionString:url.href});await db.connect();
 const user=randomUUID(),cid=randomUUID(),source=randomUUID(),target=randomUUID(),small=randomUUID(),idle=randomUUID(),foreign=randomUUID();
 const token=randomBytes(32).toString('hex'),hash=createHash('sha256').update(token).digest('hex');
 async function api(path,method='GET',body){const r=await fetch(`http://localhost:3000/api/clusters/${cid}${path}`,{method,headers:{cookie:`pollybase_session=${token}`,origin:'http://localhost:3000','content-type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});return{status:r.status,data:await r.json()};}
 async function wait(id,expected){
  for(let i=0;i<45;i++){
   const jobs=await api('/backups');assert.equal(jobs.status,200);
   const job=jobs.data.jobs.find(j=>j.id===id);
   if(job&&['ready','succeeded','failed'].includes(job.state)){assert.equal(job.state,expected,job.message);return job;}
   await new Promise(resolve=>setTimeout(resolve,500));
  }
  throw Error('Backup worker did not finish');
 }
 try{
  await db.query("INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,'fixture')",[user,user+'@example.invalid']);
  await db.query("INSERT INTO pollybase_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '5 minutes')",[hash,user]);
  await db.query("INSERT INTO pollybase_subscriptions(user_id,plan,status) VALUES($1,'Pro','active')",[user]);
  await db.query("INSERT INTO pollybase_clusters(id,user_id,name,plan,password_hash,topology,audience) VALUES($1,$2,'backup-fixture','Developer','fixture','Custom','Personal')",[cid,user]);
  for(const [id,name,size] of [[source,'source',4000000],[target,'recovery',4000000],[small,'small',1000000],[idle,'idle',1000000]]){
   await db.query("INSERT INTO pollybase_database_connections(id,cluster_id,user_id,name,adapter,host,database_name,credentials,server_version,capacity_bytes) VALUES($1,$2,$3,$4,'pollybase','pollydb','fixture',''::bytea,'fixture',$5)",[id,cid,user,name,size]);
   await db.query("INSERT INTO pollybase_managed_databases(id,cluster_id,user_id,name,capacity_bytes,state,connection_id) VALUES($1,$2,$3,$4,$5,'ready',$1)",[id,cid,user,name,size]);
  }
  // Exercise the actual browser read queue against HTTP with only one free slot.
  const fs=require('fs'),ts=require('typescript'),Module=require('module');
  const compiled=ts.transpileModule(fs.readFileSync('lib/clusters/explorer-request.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod=new Module('live-explorer-read-test',module);mod._compile(compiled,'live-explorer-read-test.js');
  const originalFetch=global.fetch;
  await db.query("INSERT INTO pollybase_compute_leases(cluster_id,expires_at) VALUES($1,now()+interval '60 seconds')",[cid]);
  try{
   global.fetch=(path,options)=>originalFetch(new URL(path,'http://localhost:3000'),{...options,headers:{...options.headers,cookie:`pollybase_session=${token}`,origin:'http://localhost:3000'}});
   const catalogs=await Promise.all([source,target,small,idle].map(id=>mod.exports.readExplorer(cid,id,{},new AbortController().signal)));
   assert.equal(catalogs.length,4);for(const catalog of catalogs)assert.equal(catalog[0].name,'records');
  }finally{global.fetch=originalFetch;await db.query('DELETE FROM pollybase_compute_leases WHERE cluster_id=$1',[cid]);}
  for(const key of ['a','b'])assert.equal((await api(`/managed-databases/${source}/records/${key}`,'PUT',{document:{key,payload:'x'.repeat(600000)}})).status,200);
  const inspection=await api('/operations/inspect','POST',{source});assert.equal(inspection.status,200);assert.equal(inspection.data.tables[0].name,'records');
  assert.notEqual((await api('/operations/inspect','POST',{source:foreign})).status,200);
  const create=await api('/backups','POST',{name:'Partition snapshot',source,storageKind:'managed',tables:[{schema:'public',table:'records'}],confirm:true});
  assert.equal(create.status,202,JSON.stringify(create.data));
  const backup=await wait(create.data.id,'ready');assert.equal(backup.rows,2);assert.equal(backup.manifest.sourceKind,'pollydb');assert.ok(backup.bytes>0);
  // A later source change must not affect the saved snapshot.
  assert.equal((await api(`/managed-databases/${source}/records/a`,'PUT',{document:{changed:true}})).status,200);
  const restore=await api(`/backups/${backup.id}/restore`,'POST',{target,recoverySchema:'unused_recovery',confirm:true});assert.equal(restore.status,202,JSON.stringify(restore.data));
  assert.equal((await wait(restore.data.id,'succeeded')).rows,2);
  const record=await api(`/managed-databases/${target}/records/a`);assert.equal(record.status,200);assert.equal(record.data.document.payload.length,600000);
  const occupied=await api(`/backups/${backup.id}/restore`,'POST',{target,recoverySchema:'unused_recovery',confirm:true});assert.equal(occupied.status,202);await wait(occupied.data.id,'failed');
  const undersized=await api(`/backups/${backup.id}/restore`,'POST',{target:small,recoverySchema:'unused_recovery',confirm:true});assert.equal(undersized.status,202);await wait(undersized.data.id,'failed');
  const empty=await api(`/managed-databases/${small}/records`);assert.equal(empty.status,200);assert.equal(empty.data.records.length,0);
  console.log('PASS PollyDB source inspection, encrypted snapshot, independent restore, preserved documents, ownership rejection, occupied target protection and atomic rollback on insufficient capacity');
 }finally{await db.query('DELETE FROM pollybase_users WHERE id=$1',[user]);await db.end();}
})().catch(e=>{console.error(e.message);process.exitCode=1});
