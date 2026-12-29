import assert from 'node:assert/strict';
import test from 'node:test';
import {databaseMetrics,percentile95} from '../lib/clusters/database-metrics.ts';

const now=Date.parse('2026-12-21T00:00:00Z');
test('staggered initial checks do not create a false jump in the query chart',()=>{
  const a=database('a','a',101),b=database('b','b',200);
  a.telemetry.samples.unshift({...a.telemetry.samples[0],at:new Date(now-2000).toISOString(),queryCalls:100});
  b.telemetry.samples[0].at=new Date(now-1000).toISOString();
  assert.deepEqual(databaseMetrics([a,b],now).series[0],[{at:now-1000,value:300},{at:now,value:301}]);
});
test('Pollydb counters remain separate, carry forward idle counts and never add latency checks',()=>{
  const managed=(id,count)=>({...database(id,'pollydb:'+id,count,0),adapter:'pollybase'});
  const idle=managed('idle',7);
  idle.telemetry.samples[0].at=new Date(now-90000000).toISOString();
  const stats=databaseMetrics([idle,managed('active',5),managed('empty',0),database('external','pg',9)],now);
  assert.equal(stats.queries,21);
  assert.equal(stats.groups.length,4);
  assert.equal(stats.series[0].at(-1).value,21);
  assert.equal(stats.partialQueries,false);
  assert.equal(stats.samples,1);
  assert.equal(databaseMetrics([idle],now).p95,null);
});
function database(id,source,queries,latency=100){return{id,name:id,status:'connected',verifiedAt:new Date(now).toISOString(),latencyMs:latency,telemetry:{source,queryCalls:queries,replicationLagMs:null,samples:[{at:new Date(now).toISOString(),latencyMs:latency,queryCalls:queries,replicationLagMs:null}]}};}
test('query counters do not double count aliases of the same upstream database',()=>{
  const stats=databaseMetrics([database('first','shared',42),database('second','shared',42),database('third','other',10)],now);
  assert.equal(stats.queries,52);assert.equal(stats.groups.length,2);assert.equal(stats.lag,null);
});
test('P95 uses measured connection checks and ignores observations older than 24 hours',()=>{
  assert.equal(percentile95(Array.from({length:20},(_,index)=>index+1)),19);
  const old=database('old','old',null,9999);old.telemetry.samples[0].at=new Date(now-86400001).toISOString();
  const stats=databaseMetrics([database('current','current',null,123),old],now);
  assert.equal(stats.p95,123);assert.equal(stats.samples,1);assert.equal(stats.queries,null);
});
test('missing replication data is not shown as zero, and actual zero counters remain valid',()=>{
  const row=database('first','shared',0);
  const stats=databaseMetrics([row],now);assert.equal(stats.queries,0);assert.equal(stats.lag,null);
  row.telemetry.replicationLagMs=0;row.telemetry.samples[0].replicationLagMs=0;
  assert.equal(databaseMetrics([row],now).lag,0);
});

test('overview uses only successful current-cluster probes for the 24h P95',()=>{
 const db={...database('primary','primary',2),id:'primary',adapter:'pollybase'};
 const sample=(latency,offset=0,ok=true)=>({at:new Date(now+offset).toISOString(),latency,ok});
 const history=[{id:db.id,samples:[sample(12.941),sample(14.097,-10),sample(11.421,-20),sample(14.549,-30),
  sample(100,-86400001),sample(200,1000),sample(99,0,false),sample(-1),sample(NaN)]},
  {id:'other',samples:[sample(333)]}];
 const result=databaseMetrics([db],now,history);
 assert.equal(result.samples,4);
 assert.equal(result.p95,14.549);
 assert.equal(result.series[1].at(-1).value,result.p95);
 assert.deepEqual(result.series[0],databaseMetrics([db],now).series[0]);
 assert.equal(databaseMetrics([db],now+86400001,history.slice(0,1).map(d=>({...d,samples:d.samples.slice(0,4)}))).samples,0);
});
