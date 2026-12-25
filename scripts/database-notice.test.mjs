import test from 'node:test';
import assert from 'node:assert/strict';
import {rememberDatabaseNotice,takeDatabaseNotice} from '../lib/clusters/database-notice.ts';

function store(){const entries=new Map();return {entries,getItem:key=>entries.get(key)??null,setItem:(key,value)=>entries.set(key,value),removeItem:key=>entries.delete(key)}}

test('connection success survives navigation and is consumed once for its cluster',()=>{
 const storage=store();rememberDatabaseNotice('cluster-one','connected','db1',storage);
 assert.equal(takeDatabaseNotice('cluster-two',storage),null);
 const notice=takeDatabaseNotice('cluster-one',storage);
 assert.equal(notice.name,'db1');assert.equal(notice.kind,'connected');
 assert.deepEqual(Object.keys(notice).sort(),['createdAt','kind','name']);
 assert.equal(takeDatabaseNotice('cluster-one',storage),null);assert.equal(storage.entries.size,0);
});

test('provisioning stays distinct from a ready partition, even if storage is blocked',()=>{
 const blocked={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')},removeItem(){throw Error('blocked')}};
 rememberDatabaseNotice('pending','provisioning','primary',blocked);
 assert.equal(takeDatabaseNotice('pending',blocked).kind,'provisioning');
 assert.equal(takeDatabaseNotice('pending',blocked),null);
});

test('expired, malformed, and invalid notices never appear',()=>{
 const storage=store();
 for(const value of [JSON.stringify({kind:'connected',name:'old',createdAt:Date.now()-120000}),'not-json',JSON.stringify({kind:'invalid',name:'db',createdAt:Date.now()})]){
  storage.setItem('pollybase:database-notice:expired',value);
  assert.equal(takeDatabaseNotice('expired',storage),null);
 }
});
