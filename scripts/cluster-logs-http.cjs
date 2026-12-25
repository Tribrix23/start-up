const {Client}=require('pg'),{randomUUID,randomBytes,createHash}=require('crypto'),assert=require('assert/strict');
require('@next/env').loadEnvConfig(process.cwd(),true);
(async()=>{
 const url=new URL(process.env.DATABASE_URL);if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Local fixtures only');
 const db=new Client({connectionString:url.href});await db.connect();
 const user=randomUUID(),cid=randomUUID(),other=randomUUID(),foreign=randomUUID(),secret='NEVER_LOG_THIS_'+randomUUID();
 let gatewayKey='';
 const token=randomBytes(32).toString('hex'),hash=createHash('sha256').update(token).digest('hex');
 async function api(cluster,path,method='GET',body){const gateway=path.startsWith('/gateway'),requestURL=gateway?`http://localhost:3000/api/gateway/pb-${cluster.replaceAll('-','')}${path.slice(8)}`:`http://localhost:3000/api/clusters/${cluster}${path}`;const r=await fetch(requestURL,{method,headers:{cookie:`pollybase_session=${token}`,origin:'http://localhost:3000','content-type':'application/json',...(gateway?{authorization:'Bearer '+gatewayKey}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});return{status:r.status,data:await r.json(),requestId:r.headers.get('x-pollybase-request-id')};}
 try{
  for(const id of [user,other])await db.query("INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,'fixture')",[id,id+'@example.invalid']);
  await db.query("INSERT INTO pollybase_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '5 minutes')",[hash,user]);
  for(const [id,owner] of [[cid,user],[foreign,other]])await db.query("INSERT INTO pollybase_clusters(id,user_id,name,plan,password_hash,topology,audience) VALUES($1,$2,'logs-fixture','Developer','fixture','Custom','Personal')",[id,owner]);
  await db.query("INSERT INTO pollybase_cluster_events(cluster_id,severity,source,message,created_at) SELECT $1,CASE WHEN n%3=0 THEN 'error' WHEN n%3=1 THEN 'warning' ELSE 'info' END,'Fixture','fixture event '||n,now()-interval '30 seconds' FROM generate_series(1,235)n",[cid]);
  await db.query("INSERT INTO pollybase_cluster_events(cluster_id,severity,source,message) VALUES($1,'error','Private','other tenant secret')",[foreign]);
  const first=await api(cid,'/logs?sources=Fixture&limit=100');assert.equal(first.status,200,JSON.stringify(first.data));
  assert.equal(first.data.total,235);assert.equal(first.data.entries.length,100);assert.equal(first.data.hasMore,true);
  assert.equal(first.data.histogram.reduce((n,b)=>n+b.count,0),235);
  for(const source of ['Policy','Backup','PollyDB','Database','Security','Cron'])assert.ok(first.data.sources.some(s=>s.source===source&&s.count===0),'Wired zero-count source missing: '+source);
  const all=[...first.data.entries];let page=first.data;
  while(page.hasMore){const last=page.entries.at(-1),q=new URLSearchParams({sources:'Fixture',limit:'100',from:first.data.from,to:first.data.to,beforeAt:last.at,beforeId:last.id});const result=await api(cid,'/logs?'+q);assert.equal(result.status,200,JSON.stringify(result.data));page=result.data;all.push(...page.entries);}
  assert.equal(all.length,235);assert.equal(new Set(all.map(e=>e.id)).size,235);
  const filtered=await api(cid,'/logs?sources=Fixture&levels=error&q=event');assert.equal(filtered.status,200);assert.ok(filtered.data.entries.every(e=>e.severity==='error'));
  assert.equal((await api(foreign,'/logs')).status,404);
  assert.equal((await api(cid,'/logs?levels=bad')).status,400);
  assert.equal((await api(cid,'/logs?limit=9999')).status,400);
  assert.equal((await api(cid,'/logs?from=invalid')).status,400);
  await db.query("INSERT INTO pollybase_cluster_events(cluster_id,severity,source,message,method,path,status_code,request_id) VALUES($1,'info','API Gateway','legacy dashboard poll','GET','/api/clusters/:cluster/cascades',200,gen_random_uuid())",[cid]);
  assert.equal((await api(cid,'/logs?q=legacy+dashboard+poll')).data.total,0,'Historical dashboard polling noise must be excluded');
  const quietBefore=Number((await db.query("SELECT count(*) FROM pollybase_cluster_events WHERE cluster_id=$1 AND request_id IS NOT NULL",[cid])).rows[0].count);
  await api(cid,'/cascades');await api(cid,'/settings');
  await new Promise(resolve=>setTimeout(resolve,200));
  assert.equal(Number((await db.query("SELECT count(*) FROM pollybase_cluster_events WHERE cluster_id=$1 AND request_id IS NOT NULL",[cid])).rows[0].count),quietBefore,'Successful dashboard polling must not generate new log noise');
  await db.query("INSERT INTO pollybase_cluster_events(cluster_id,severity,source,message,method,path,status_code,request_id) VALUES($1,'error','API Gateway','poll failed visibly','GET','/api/clusters/:cluster/cascades',503,gen_random_uuid())",[cid]);
  assert.equal((await api(cid,'/logs?q=poll+failed+visibly')).data.total,1,'Failed polls must remain visible');
  gatewayKey='pb_dev_'+randomBytes(32).toString('hex');
  await db.query("INSERT INTO pollybase_cluster_api_keys(cluster_id,user_id,name,environment,prefix,token_hash,scopes) VALUES($1,$2,'log test','development',$3,$4,ARRAY['gateway:read'])",[cid,user,gatewayKey.slice(0,15),createHash('sha256').update(gatewayKey).digest('hex')]);
  const before=await api(cid,'/logs?sources=API+Gateway');
  const correlation=await api(cid,'/gateway?secret='+secret);assert.ok(correlation.requestId,'Request correlation must survive the Next.js proxy');
  await api(cid,'/gateway/v1/query','POST',{sql:secret});
  let captured;
  for(let i=0;i<25;i++){
   captured=await api(cid,'/logs?sources=API+Gateway');assert.equal(captured.status,200);
   if(captured.data.total>=before.data.total+2)break;
   await new Promise(resolve=>setTimeout(resolve,150));
  }
  assert.ok(captured.data.total>=before.data.total+2,'New requests must arrive without manual server refresh');
  assert.ok(captured.data.entries.some(e=>e.method==='GET'&&e.status===200&&e.path.includes(':cluster')));
  assert.ok(captured.data.entries.some(e=>e.status>=400&&e.severity==='warning'));
  assert.ok(captured.data.entries.every(e=>e.durationMs>=0&&e.requestId));
  assert.equal(JSON.stringify(captured.data).includes(secret),false);
  const status=await api(cid,'/logs?sources=API+Gateway&status=4xx&method=POST');assert.equal(status.status,200);assert.ok(status.data.entries.length>0);assert.ok(status.data.entries.every(e=>e.status>=400&&e.status<500&&e.method==='POST'));
  const exact=await api(cid,'/logs?q='+captured.data.entries[0].requestId);assert.ok(exact.data.entries.length>0);
  await api(cid,'/managed-databases','POST',{name:'bad size',capacityBytes:0});
  for(let i=0;i<20;i++){const category=await api(cid,'/logs?sources=PollyDB');if(category.data.total>0)break;await new Promise(resolve=>setTimeout(resolve,100));}
  const category=await api(cid,'/logs?sources=PollyDB');assert.ok(category.data.entries.some(e=>e.method==='POST'&&e.status===400),'Real PollyDB operations must use their actual source category');
  console.log('PASS live request arrival, redaction, owner isolation, time/source/level/search/status/method filters, timeline counts and stable multi-page history');
 }finally{await db.query('DELETE FROM pollybase_users WHERE id=ANY($1::uuid[])',[[user,other]]);await db.end();}
})().catch(e=>{console.error(e.message);process.exitCode=1});
