import assert from 'node:assert/strict';
import test from 'node:test';
import {monitoringCounter,hourlyMonitoringSamples,MONITORING_INTERVAL_MS,MONITORING_MAX_GAP_MS} from '../lib/clusters/monitoring.ts';

const start=Date.parse('2026-12-23T00:00:00Z');
const sample=(offset,commits,extra={})=>({at:new Date(start+offset).toISOString(),ok:true,reset:null,commits,...extra});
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
