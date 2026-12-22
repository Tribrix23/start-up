// Explicit demo against already-registered databases. Creates only a sample
// policy/collection and uses the sample table prepared by the opt-in Go check.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, unlinkSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve, join } from 'node:path';
import pg from 'pg';

if(process.env.POLLYBASE_DEMO_EXISTING!=='1'||!process.env.TEST_DATABASE_URL)throw Error('Explicit existing-database demo configuration is required.');
const work=resolve('.codex'),prepared=JSON.parse(readFileSync(join(work,'existing-demo-source.json'),'utf8'));
assert.equal(prepared.independent,true);assert.match(prepared.sourceTable,/^sharding_demo_[a-z0-9_]+$/);
mkdirSync(work,{recursive:true});
const pool=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});
const base='http://localhost:3000',cid=prepared.clusterId,policyId=randomUUID();
const bearer='pb_dev_'+randomBytes(32).toString('hex'),cookie=randomBytes(32).toString('hex');
const keyId=randomUUID(),cookieHash=createHash('sha256').update(cookie).digest('hex');
const report={cluster:'david',clusterId:cid,sourceTable:prepared.sourceTable,initialRows:prepared.initialRows,copies:1,steps:[],policyId};
let collectionId;
const record=(step,status,details={})=>{report.steps.push({step,status,...details});console.log(JSON.stringify({step,status,...details}));writeFileSync(join(work,'sharding-curl-demo-report.json'),JSON.stringify(report,null,2));};

function curl(method,path,body,{session=false,requestId,expected=200,log=true}={}){
 const url=base+path,config=['header = "Content-Type: application/json"'];
 if(session){config.push('header = '+JSON.stringify('Cookie: pollybase_session='+cookie));config.push('header = '+JSON.stringify('Origin: '+base));}
 else config.push('header = '+JSON.stringify('Authorization: Bearer '+bearer));
 if(requestId)config.push('header = '+JSON.stringify('Idempotency-Key: '+requestId));
 const args=['--silent','--show-error','--max-time','35','--config','-','--request',method,'--write-out','\n%{http_code}',url];
 let file;
 if(body!==undefined){file=join(work,'curl-body-'+randomUUID()+'.json');writeFileSync(file,JSON.stringify(body),{mode:0o600});args.push('--data-binary','@'+file);}
 let result;try{result=spawnSync('curl.exe',args,{input:config.join('\n')+'\n',encoding:'utf8',windowsHide:true,maxBuffer:2*1024*1024});}finally{if(file)unlinkSync(file);}
 if(result.status!==0)throw Error('curl transport failed for '+method+' '+path);
 const split=result.stdout.lastIndexOf('\n'),status=Number(result.stdout.slice(split+1));
 let data;try{data=JSON.parse(result.stdout.slice(0,split));}catch{throw Error('Non-JSON API response for '+path)}
 assert.equal(status,expected,data.error??`Unexpected HTTP ${status} for ${method} ${path}`);
 if(log)record(method+' '+path,status);
 return data;
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function poll(description,predicate){
 const deadline=Date.now()+12*60*1000;let last='';
 while(Date.now()<deadline){const state=curl('GET',`/api/clusters/${cid}/sharding/${collectionId}/import`,undefined,{log:false}).import;
  const progress=state.phase+':'+Math.floor(state.imported/10);
  if(progress!==last){record(description,200,{phase:state.phase,verifiedRows:state.imported,currentOwner:state.currentOwner});last=progress;}
  if(predicate(state))return state;
  if(state.state==='failed'||state.state==='needs_review')throw Error(state.message);
  await wait(1800);
 }
 throw Error('Demo timed out while '+description);
}

try{
 const owner=(await pool.query('SELECT user_id FROM pollybase_clusters WHERE id=$1',[cid])).rows[0]?.user_id;assert.ok(owner);
 await pool.query("INSERT INTO pollybase_sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '20 minutes')",[owner,cookieHash]);
 await pool.query("INSERT INTO pollybase_cluster_api_keys(id,cluster_id,user_id,name,environment,prefix,token_hash,scopes,expires_at) VALUES($1,$2,$3,'Temporary curl demonstration','development',$4,$5,ARRAY['gateway:read','gateway:write','cluster:orchestrate'],now()+interval '20 minutes')",[keyId,cid,owner,bearer.slice(0,15),createHash('sha256').update(bearer).digest('hex')]);
 const graph=curl('GET',`/api/clusters/${cid}/topology`,undefined,{session:true,log:false});
 graph.edges.push({id:policyId,source:prepared.connectionIds[0],target:prepared.connectionIds[1],type:'sharding',name:'Curl demo · existing data',description:'Sample table only. Real curl online-migration verification.',settings:{strategy:'hash',key:'tenant_id',shards:2}});
 curl('PUT',`/api/clusters/${cid}/topology`,graph,{session:true});
 const created=curl('POST',`/api/clusters/${cid}/sharding`,{policyId,name:'curl-existing-data-demo',nodes:prepared.connectionIds,copies:1,source:{sourceId:prepared.connectionIds[0],schema:'public',table:prepared.sourceTable,key:'id',mode:'online',confirmOnline:true}},{expected:201});
 collectionId=created.id;report.collectionId=collectionId;report.basePath=`/api/clusters/${cid}/sharding/${collectionId}`;writeFileSync(join(work,'sharding-curl-demo-report.json'),JSON.stringify(report,null,2));
 await poll('Wait for source capture',state=>state.captureReady);
 const route=report.basePath,recordPath=route+'/records/';
 const original=curl('GET',recordPath+'event-0001');assert.equal(original.document.message,'existing-row-1');assert.equal(original.owner,'source');
 const before={document:{id:'event-0001',tenant_id:'tenant-01',message:'updated-during-copy'}};
 curl('PUT',recordPath+'event-0001',before,{requestId:'curl-demo-before-cutover-0001'});
 curl('DELETE',recordPath+'event-0002',undefined,{requestId:'curl-demo-delete-during-copy-0002'});
 curl('PUT',recordPath+'event-0121',{document:{id:'event-0121',tenant_id:'tenant-01',message:'inserted-during-copy'}},{requestId:'curl-demo-insert-during-copy-0121'});
 const sourceQuery=curl('POST',route+'/query',{partitionKey:'tenant-01',where:{message:'updated-during-copy'},limit:5});assert.equal(sourceQuery.records[0].key,'event-0001');
 await poll('Copy and journal replay',state=>state.snapshotComplete);
 // This table is a demo and all its traffic is generated above through Pollybase.
 curl('POST',route+'/import/cutover',{confirmTraffic:true},{expected:202});
 await poll('Confirmed owner switch',state=>state.state==='succeeded');
 const migrated=curl('GET',recordPath+'event-0001');assert.equal(migrated.document.message,'updated-during-copy');assert.equal(migrated.owner,undefined);
 curl('GET',recordPath+'event-0002',undefined,{expected:404});
 const inserted=curl('GET',recordPath+'event-0121');assert.equal(inserted.document.message,'inserted-during-copy');
 curl('PUT',recordPath+'event-0001',{document:{id:'event-0001',tenant_id:'tenant-01',message:'after-cutover'}},{requestId:'curl-demo-after-cutover-0001'});
 curl('PUT',recordPath+'event-0001',before,{requestId:'curl-demo-before-cutover-0001'});
 const latest=curl('GET',recordPath+'event-0001');assert.equal(latest.document.message,'after-cutover');
 const finalQuery=curl('POST',route+'/query',{partitionKey:'tenant-01',where:{message:'after-cutover'},limit:5});assert.equal(finalQuery.records.length,1);assert.equal(finalQuery.records[0].key,'event-0001');
 const runtime=curl('GET',`/api/clusters/${cid}/sharding`,undefined,{log:false}).collections.find(item=>item.id===collectionId);assert.equal(runtime.records,120);
 report.result='passed';report.finalRecords=runtime.records;report.finishedAt=new Date().toISOString();
 record('PASS: source traffic, online migration, delete, insert, managed query, and safe retry across cutover',200,{records:runtime.records,collectionId});
}catch(error){report.result='failed';report.error=error.message;writeFileSync(join(work,'sharding-curl-demo-report.json'),JSON.stringify(report,null,2));throw error;}
finally{
 await pool.query('UPDATE pollybase_cluster_api_keys SET revoked_at=now() WHERE id=$1',[keyId]);
 await pool.query('DELETE FROM pollybase_sessions WHERE token_hash=$1',[cookieHash]);
 await pool.end();
}
