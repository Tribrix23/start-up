import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
if (!process.env.TEST_DATABASE_URL) throw Error('Set TEST_DATABASE_URL');
process.env.DATABASE_URL=process.env.TEST_DATABASE_URL;
const { database }=await import('../lib/db.ts');
const { createSession }=await import('../lib/auth/sessions.ts');
const user=randomUUID(),other=randomUUID(),cid=randomUUID(),a=randomUUID(),b=randomUUID(),base='http://localhost:3000';
let cookie='';
async function call(method='GET',body,auth=cookie) {return fetch(`${base}/api/clusters/${cid}/topology`,{method,headers:{Cookie:auth,Origin:base,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});}
try {
 for(const uid of [user,other]) await database().query("INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,'unused')",[uid,uid+'@example.invalid']);
 cookie='pollybase_session='+(await createSession(database(),user)).token;
 await database().query("INSERT INTO pollybase_clusters(id,user_id,name,plan,password_hash,topology,audience) VALUES($1,$2,'topology-http','Developer','unused','Custom','Personal')",[cid,user]);
 for(const [index,node] of [a,b].entries())await database().query("INSERT INTO pollybase_database_connections(id,cluster_id,user_id,name,adapter,host,database_name,credentials) VALUES($1,$2,$3,$4,'supabase','fixture.invalid','fixture',$5)",[node,cid,user,['first','second'][index],Buffer.from('fixture')]);
 const initial=await call();assert.equal(initial.status,200,await initial.clone().text());const graph=await initial.json();assert.deepEqual(graph,{revision:0,positions:{},edges:[]});
 graph.positions[a]={x:120,y:160};graph.positions[b]={x:600,y:360};graph.edges=[{id:randomUUID(),source:a,target:b,type:'routing',name:'Route draft',description:'Fixture',settings:{strategy:'read-preferred',readWeight:80}}];
 const saved=await call('PUT',graph);assert.equal(saved.status,200,await saved.clone().text());const next=await saved.json();assert.equal(next.revision,1);
 const loaded=await call();assert.deepEqual(await loaded.json(),next);
 assert.equal((await call('PUT',graph)).status,409);
 const edited={...next,edges:next.edges.map(edge=>({...edge,name:'Updated route',settings:{strategy:'round-robin',readWeight:50}}))};
 const updated=await call('PUT',edited);assert.equal(updated.status,200,await updated.clone().text());let latest=await updated.json();assert.equal(latest.edges[0].settings.readWeight,50);
 const invalid=await call('PUT',{...latest,edges:latest.edges.map(edge=>({...edge,settings:{strategy:'round-robin',readWeight:101}}))});assert.equal(invalid.status,400);
 const linked = {...latest,edges:[...latest.edges,
  {id:randomUUID(),source:a,target:b,type:'sharding',name:'Hash shards',description:'',settings:{strategy:'hash',key:'id',shards:2}},
  {id:randomUUID(),source:a,target:b,type:'replication',name:'Mirror',description:'',settings:{mode:'asynchronous'}},
  {id:randomUUID(),source:a,target:b,type:'resilience',name:'Recovery',description:'',settings:{mode:'manual',intervalSeconds:30,failureThreshold:3}},
  {id:randomUUID(),source:b,target:a,type:'routing',name:'Reverse route',description:'',settings:{strategy:'round-robin',readWeight:50}}
 ]};
 const multi=await call('PUT',linked);assert.equal(multi.status,200,await multi.clone().text());latest=await multi.json();
 assert.equal(latest.edges.length,5);assert.deepEqual(await (await call()).json(),latest);
 const {topologyLinkGeometry}=await import('../lib/clusters/topology.ts');
 const paths=topologyLinkGeometry(latest.edges,latest.positions);assert.equal(paths.length,5);
 assert.equal(new Set(paths.map(item=>item.label.x+':'+item.label.y)).size,5,'Parallel and reverse link labels must stay distinct');
 const changed=await call('PUT',{...latest,edges:latest.edges.map(edge=>edge.type==='sharding'?{...edge,name:'Tenant shards',settings:{strategy:'hash',key:'tenant_id',shards:2}}:edge)});
 assert.equal(changed.status,200,await changed.clone().text());latest=await changed.json();
 assert.equal(latest.edges.length,5);assert.equal(latest.edges.find(edge=>edge.type==='sharding').settings.key,'tenant_id');
 const removed=await call('PUT',{...latest,edges:[]});assert.equal(removed.status,409,'Saved policies require explicit confirmed deletion');
 for(const edge of [...latest.edges]){
  const response=await fetch(`${base}/api/clusters/${cid}/topology/policies/${edge.id}`,{method:'DELETE',headers:{Cookie:cookie,Origin:base,'Content-Type':'application/json'},body:JSON.stringify({name:edge.name,revision:latest.revision})});
  assert.equal(response.status,200,await response.clone().text());latest=await response.json();
 }
 assert.deepEqual((await (await call()).json()).edges,[]);
 const otherCookie='pollybase_session='+(await createSession(database(),other)).token;
 assert.equal((await call('GET',undefined,otherCookie)).status,404);
 assert.equal((await call('PUT',next,otherCookie)).status,404);
 assert.equal((await call('GET',undefined,'')).status,401);
 const foreign=await fetch(`${base}/api/clusters/${cid}/topology`,{method:'PUT',headers:{Cookie:cookie,Origin:'https://foreign.invalid','Content-Type':'application/json'},body:JSON.stringify(next)});assert.equal(foreign.status,403);
 console.log('PASS: multiple parallel and reverse policy links, separate curve labels, independent policy edits, website policy create/edit/delete, settings validation, persisted topology, revision conflicts, owner isolation, authentication and cross-origin write rejection.');
} finally {await database().query('DELETE FROM pollybase_users WHERE id=ANY($1::uuid[])',[[user,other]]);await database().end();}
