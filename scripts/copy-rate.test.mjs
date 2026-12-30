import test from 'node:test';
import assert from 'node:assert/strict';
import {copyRateMeter} from '../lib/clusters/copy-rate.ts';

test('uneven status reads use elapsed seconds and age out old observations',()=>{
 const meter=copyRateMeter();
 assert.equal(meter('a',300,0),undefined);
 meter('a',350,2000);
 meter('a',1200,8000);
 assert.deepEqual(meter('a',1300,10000),{rate:100,seconds:10});
 for(let t=12000;t<=40000;t+=2000)meter('a',1300,t);
 assert.equal(meter('a',1300,42000).rate,0);
});
test('job changes, counter resets, pauses and interrupted polling restart measurement',()=>{
 const meter=copyRateMeter();
 meter('a',0,0);
 assert.equal(meter('b',900,10000),undefined);
 assert.equal(meter('b',0,20000),undefined);
 assert.equal(meter('b',50,31000),undefined);
 meter('',0,32000);
 assert.equal(meter('b',55,41000),undefined);
});
