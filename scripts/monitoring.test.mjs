import assert from 'node:assert/strict';
import test from 'node:test';
import {monitoringReport,monitoringCounter,hourlyMonitoringSamples,performanceReadings,MONITORING_INTERVAL_MS,MONITORING_MAX_GAP_MS} from '../lib/clusters/monitoring.ts';

const start=Date.parse('2026-12-23T00:00:00Z');
const sample=(offset,commits,extra={})=>({at:new Date(start+offset).toISOString(),ok:true,reset:null,commits,...extra});
test('performance summaries use valid intervals and weight each recorded probe equally',()=>{
 const h=MONITORING_INTERVAL_MS;
 const a={id:'a',name:'a',adapter:'postgres',samples:[
  sample(0,12,{latency:20}),sample(h,3612,{latency:55}),sample(2*h,0,{ok:false,latency:900}),
  sample(3*h,5000,{latency:10}),sample(4*h,6000,{latency:90,reset:'new'}),
 ]};
 const b={...a,id:'b',samples:[sample(h,1,{latency:30}),sample(2*h,1,{latency:10})]};
 const data=performanceReadings([a,b,{...a,adapter:'mongo'}],start+4*h,24);
 assert.equal(data.rows.length,2);
 assert.equal(data.checks,7);
 assert.equal(data.passed,6);
 assert.equal(data.latency,90);
 assert.equal(data.commits,3600);
 assert.equal(data.rows[1].rate,0);
 assert.equal(data.volume.reduce((total,v)=>total+(v??0),0),3600);
 assert.equal(data.rows[0].history.some(v=>v.checks===1&&v.passed===0),true);
});
test('no readings, zero counts and an isolated probe are distinct',()=>{
 const h=MONITORING_INTERVAL_MS;
 const db={id:'a',name:'a',adapter:'postgres',samples:[sample(h,0,{latency:0})]};
 const single=performanceReadings([db],start+h,1);
 assert.equal(single.commits,null);
 assert.equal(single.latency,0);
 assert.deepEqual(single.trend,[0]);
 const empty=performanceReadings([db],start+3*h,1);
 assert.equal(empty.latency,null);
 assert.equal(empty.checks,0);
 assert.deepEqual(empty.volume,[null]);
});
test('hourly observations produce accurate transaction totals and per-second rates',()=>{
 assert.deepEqual(monitoringCounter([sample(0,100),sample(MONITORING_INTERVAL_MS,3700),sample(2*MONITORING_INTERVAL_MS,10900)],'commits'),{total:10800,rate:1.5});
});
test('collection jitter stays valid, while missed hours are excluded',()=>{
 assert.equal(monitoringCounter([sample(0,0),sample(MONITORING_INTERVAL_MS+1000,3601)],'commits').rate,1);
 assert.equal(monitoringCounter([sample(0,0),sample(MONITORING_MAX_GAP_MS+1,1)],'commits'),null);
});
test('failed probes, resets and decreasing counters never create transaction spikes',()=>{
 for(const extra of [{ok:false},{reset:'2026-12-23T00:30:00Z'},{commits:10}]){
  assert.equal(monitoringCounter([sample(0,100),sample(MONITORING_INTERVAL_MS,200,extra)],'commits'),null);
 }
 assert.equal(monitoringCounter([sample(0,0)],'commits'),null);
});

test('dense historical samples become one real observation per hour',()=>{
 const samples=[sample(1000,1),sample(10000,2),sample(50000,3),sample(MONITORING_INTERVAL_MS+1000,4)];
 assert.deepEqual(hourlyMonitoringSamples(samples),[samples[2],samples[3]]);
 assert.deepEqual(hourlyMonitoringSamples([...samples].reverse()),[samples[2],samples[3]]);
});

test('overview and usage keep fresh gauges independent of counter coverage',()=>{
 const h=MONITORING_INTERVAL_MS;
 const first={latency:15,bytes:400,connections:3,rollbacks:0,hits:20,reads:20,inserts:5,updates:3,deletes:2};
 const db={name:'a',id:'a',adapter:'postgres',samples:[
  sample(0,40,first),sample(h,48,{...first,bytes:0,connections:0,rollbacks:2,hits:50,reads:30,updates:9}),
 ]};
 const report=monitoringReport([db],start+1.25*h,24);
 assert.deepEqual(report.totals,{commits:8,rollbacks:2,inserts:0,updates:6,deletes:0});
 assert.equal(report.buckets.at(-1).updates,6);
 assert.equal(report.rows[0].cache,.75);
 assert.equal(report.rows[0].current.connections,0);
 const single=monitoringReport([db],start+1.25*h,1);
 assert.equal(single.rows[0].current.bytes,0);
 assert.equal(single.rows[0].cache,null);
 assert.equal(single.totals.inserts,null);
 const stale=monitoringReport([db],start+2.5*h,24);
 assert.equal(stale.rows[0].current,null);
 assert.equal(stale.totals.updates,6);
});

test('row activity ignores missing hours, failed probes, resets and unsupported databases',()=>{
 const h=MONITORING_INTERVAL_MS;
 const db={id:'db',name:'db',adapter:'postgres',samples:[
  sample(0,0,{inserts:10}),sample(h,20,{inserts:15}),sample(4*h,40,{inserts:55}),
  sample(5*h,60,{inserts:60,reset:'reset'}),sample(6*h,80,{inserts:75,ok:false}),
 ]};
 const report=monitoringReport([db,{...db,id:'other'},{...db,adapter:'mongo',id:'mongo'}],start+6*h,168);
 assert.equal(report.rows[0].current,null);
 assert.equal(report.eligible.length,2);
 assert.equal(report.totals.inserts,10);
 assert.equal(report.buckets.length,24);
 assert.equal(report.buckets.at(-1).inserts,10);
 assert.equal(report.buckets[0].inserts,null);
 assert.equal(report.rows[2].last,undefined);
 assert.equal(report.rows[0].commits,20);
});
