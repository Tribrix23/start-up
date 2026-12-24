const {Client}=require('pg');
const {randomUUID,randomBytes,createHash}=require('crypto');
const assert=require('assert/strict');
require('@next/env').loadEnvConfig(process.cwd(),true);

(async()=>{
 const url=new URL(process.env.DATABASE_URL);
 if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Disposable local fixtures only');
 const db=new Client({connectionString:url.href});await db.connect();
 const user=randomUUID(),other=randomUUID(),token=randomBytes(32).toString('hex');
 const api=async(path,body,method=body?'POST':'GET')=>{
  const response=await fetch('http://localhost:3000/api/'+path,{method,headers:{cookie:'pollybase_session='+token,origin:'http://localhost:3000','content-type':'application/json'},body:body?JSON.stringify(body):undefined});
  const data=await response.json();return {status:response.status,data};
 };
 let physical=[];
 try{
  for(const id of [user,other])await db.query("INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,'fixture')",[id,id+'@example.invalid']);
  await db.query("INSERT INTO pollybase_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '10 minutes')",[createHash('sha256').update(token).digest('hex'),user]);
  const cluster=await api('clusters',{name:'tables-'+randomUUID().slice(0,8),plan:'Developer',password:'fixture-long-password',topology:'Custom',audience:'Personal',region:'auto'});
  assert.equal(cluster.status,201,JSON.stringify(cluster));const cid=cluster.data.cluster.id;
  const createPartition=async name=>{const res=await api(`clusters/${cid}/managed-databases`,{name,capacityBytes:1000000});assert.equal(res.status,201,JSON.stringify(res));return res.data.id};
  const a=await createPartition('one'),b=await createPartition('two');
  const otherToken=randomBytes(32).toString('hex');await db.query("INSERT INTO pollybase_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '10 minutes')",[createHash('sha256').update(otherToken).digest('hex'),other]);
  const forbidden=await fetch(`http://localhost:3000/api/clusters/${cid}/databases/${a}/explore`,{method:'POST',headers:{cookie:'pollybase_session='+otherToken,origin:'http://localhost:3000','content-type':'application/json'},body:'{}'});assert.equal(forbidden.status,404);
  const forbiddenRecords=await fetch(`http://localhost:3000/api/clusters/${cid}/managed-databases/${a}/records`,{headers:{cookie:'pollybase_session='+otherToken}});assert.equal(forbiddenRecords.status,404);

  const route=id=>`clusters/${cid}/databases/${id}/explore`;
  const definition={action:'create_table',schema:'public',table:'tasks',policy:'',members:[a],columns:[{name:'id',options:{type:'uuid',primary:true,defaultMode:'uuid'}},{name:'title',options:{type:'text',nullable:false}},{name:'count',options:{type:'integer',nullable:true}}]};
  let res=await api(route(a),definition,'PATCH');assert.equal(res.status,201,JSON.stringify(res));
  assert.equal((await api(route(a),definition,'PATCH')).status,409);
  res=await api(route(b),{...definition,members:[b]},'PATCH');assert.equal(res.status,201,JSON.stringify(res));
  let catalog=await api(route(a),{});assert.equal(catalog.status,200,JSON.stringify(catalog));assert.deepEqual(catalog.data.map(t=>t.name),['records','tasks']);
  assert.equal(catalog.data[1].columns[0].type,'uuid');
  res=await api(route(a)+'?insert=1',{schema:'public',table:'tasks',members:[a],rows:[{title:'First',count:3}]});assert.equal(res.status,200,JSON.stringify(res));
  const read=()=>api(route(a),{schema:'public',table:'tasks'});
  let page=await read();assert.equal(page.status,200,JSON.stringify(page));assert.equal(page.data.rows.length,1);assert.equal(page.data.rows[0][1],'First');assert.ok(page.data.tokens[0]);assert.equal(page.data.managed,false);
  assert.equal((await api(route(b),{schema:'public',table:'tasks'})).data.rows.length,0);
  const firstToken=page.data.tokens[0];
  res=await api(route(a),{schema:'public',table:'tasks',column:'title',token:firstToken,value:'Updated'},'PUT');assert.equal(res.status,200,JSON.stringify(res));
  assert.equal((await api(route(a),{schema:'public',table:'tasks',column:'title',token:firstToken,value:'stale'},'PUT')).status,409);
  res=await api(route(a),{sql:'SELECT tasks.title FROM public.tasks'});assert.equal(res.status,200,JSON.stringify(res));assert.deepEqual(res.data.rows,[['Updated']]);
  res=await api(route(a)+'?insert=1',{schema:'public',table:'tasks',members:[a],rows:[{title:'rollback',count:1},{title:'bad',count:'not-an-integer'}]});assert.equal(res.status,400,JSON.stringify(res));assert.equal((await read()).data.rows.length,1);
  res=await api(route(a),{schema:'public',table:'tasks',action:'add',column:'note',confirmation:'note',options:{type:'text',nullable:true},members:[a]},'PATCH');assert.equal(res.status,200,JSON.stringify(res));
  res=await api(route(a),{schema:'public',table:'tasks',action:'rename',column:'note',newName:'memo',confirmation:'note',members:[a]},'PATCH');assert.equal(res.status,200,JSON.stringify(res));
  res=await api(route(a),{schema:'public',table:'tasks',action:'drop',column:'memo',confirmation:'memo',members:[a]},'PATCH');assert.equal(res.status,200,JSON.stringify(res));
  res=await api(route(a),{schema:'public',table:'tasks',describe:'count'});assert.equal(res.status,200,JSON.stringify(res));
  res=await api(route(a),{schema:'public',table:'tasks',action:'edit',column:'count',newName:'count',confirmation:'count',options:{type:'bigint',nullable:true,defaultMode:'none'},members:[a]},'PATCH');assert.equal(res.status,200,JSON.stringify(res));
  const usage=async()=>Number((await db.query('SELECT used_bytes FROM pollybase_managed_databases WHERE id=$1',[a])).rows[0].used_bytes);
  assert.ok(await usage()>0);
  for(let i=0;i<3;i++){res=await api(route(a)+'?insert=1',{schema:'public',table:'tasks',members:[a],rows:[{title:'x'.repeat(250000)}]});assert.equal(res.status,200,JSON.stringify(res))}
  const fullUsage=await usage();
  res=await api(route(a)+'?insert=1',{schema:'public',table:'tasks',members:[a],rows:[{title:'x'.repeat(250000)}]});assert.equal(res.status,413,JSON.stringify(res));assert.equal(await usage(),fullUsage);
  page=await read();assert.equal(page.data.rows.length,4);
  res=await api(route(a),{schema:'public',table:'tasks',tokens:page.data.tokens.filter((_,i)=>page.data.rows[i][1]!=='Updated')},'DELETE');assert.equal(res.status,200,JSON.stringify(res));
  // SQL cannot escape the tenant catalog or resolve service metadata.
  res=await api(route(a),{sql:'SELECT * FROM public.pollybase_users'});assert.equal(res.status,400,JSON.stringify(res));
  await db.query('BEGIN');await db.query("SELECT set_config('pollybase.user_id',$1,true)",[user]);
  physical=(await db.query('SELECT physical_name FROM pollybase_managed_tables WHERE user_id=$1',[user])).rows.map(r=>r.physical_name);
  await db.query('ROLLBACK');
  // Force a non-owner role to verify physical-table RLS, even when local admin is superuser.
  const role='fixture_'+randomUUID().replaceAll('-','');
  try{
   await db.query(`CREATE ROLE "${role}"`);await db.query(`GRANT USAGE ON SCHEMA pollybase_partitions TO "${role}"`);await db.query(`GRANT SELECT ON ALL TABLES IN SCHEMA pollybase_partitions TO "${role}"`);
   await db.query('BEGIN');await db.query(`SET LOCAL ROLE "${role}"`);await db.query("SELECT set_config('pollybase.user_id',$1,true)",[other]);
   assert.equal((await db.query(`SELECT * FROM pollybase_partitions."${physical[0]}"`)).rowCount,0);await db.query('ROLLBACK');
  }finally{await db.query('ROLLBACK');await db.query(`DROP OWNED BY "${role}"`);await db.query(`DROP ROLE "${role}"`)}
  page=await read();res=await api(route(a),{schema:'public',table:'tasks',tokens:page.data.tokens},'DELETE');assert.equal(res.status,200,JSON.stringify(res));assert.equal(await usage(),0);
  assert.equal((await api(route(a),{schema:'public',table:'records'})).status,200);
  // Partition deletion must remove its actual physical tables as well as metadata.
  await db.query('DELETE FROM pollybase_users WHERE id=$1',[user]);
  for(const name of physical)assert.equal((await db.query('SELECT to_regclass($1) AS rel',['pollybase_partitions.'+name])).rows[0].rel,null);
  console.log('PASS PollyDB custom table creation, catalog, UUID defaults, typed CRUD, SQL reads, DDL, stale tokens, rollback, quotas, RLS isolation, built-in records, and physical cleanup');
 }finally{
  await db.query('ROLLBACK');await db.query('DELETE FROM pollybase_users WHERE id=ANY($1::uuid[])',[[user,other]]);await db.end();
 }
})().catch(e=>{console.error(e.stack||e.message);process.exitCode=1});
