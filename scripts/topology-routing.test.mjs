import assert from 'node:assert/strict';
import test from 'node:test';
import {defaultPolicySettings,policyConfigurationSignature,policyConnectionIssue,shardPolicyWorking} from '../lib/clusters/topology.ts';

test('a busy sibling locks membership until every table finishes',()=>{
 const ready={importState:'succeeded',groupState:'active',retiredBuckets:0};
 for(const busy of [
  {importState:'queued'}, {importState:'running'}, {groupState:'migrating'},
  {movingBuckets:1}, {repairingRecords:1}, {retiredBuckets:1}, {publicCleanupBuckets:1}
 ]){
  assert.equal([ready,busy].some(shardPolicyWorking),true);
 }
 assert.equal([ready,{}, {importState:'needs_review'},{importState:'failed'}].some(shardPolicyWorking),false);
});

test('policy choices respect all connected databases',()=>{
 for(const managed of ['pollybase','pollybase-isolated']){
  assert.equal(policyConnectionIssue('sharding',[managed,'supabase']),'');
  assert.equal(!!policyConnectionIssue('replication',[managed,'supabase']),managed==='pollybase');
  assert.equal(!!policyConnectionIssue('replication',['supabase',managed]),managed==='pollybase');
  for(const type of ['routing','resilience']){
   assert.match(policyConnectionIssue(type,['supabase','neon',managed]),/PollyDB/);
  }
 }
 assert.match(policyConnectionIssue('replication',['mongo','mongo']),/PostgreSQL/);
 for(const type of ['replication','sharding']){
  assert.equal(policyConnectionIssue(type,['supabase','neon']),'');
 }
});

const policy=settings=>({id:'policy',source:'a',target:'b',type:'sharding',name:'Orders',description:'',settings});

test('new sharding policies defer the routing column to table setup',()=>{
 const settings=defaultPolicySettings('sharding');
 assert.equal(settings.keyMode,'auto');
 assert.equal(settings.key,undefined);
 assert.equal(settings.strategy,'hash');
});

test('legacy policy signatures preserve the old id default without opting into automatic routing',()=>{
 assert.equal(policyConfigurationSignature(policy(undefined)),policyConfigurationSignature(policy({strategy:'hash',key:'id',shards:2})));
 assert.notEqual(policyConfigurationSignature(policy(undefined)),policyConfigurationSignature(policy(defaultPolicySettings('sharding'))));
 assert.notEqual(policyConfigurationSignature(policy({strategy:'hash',key:'customer_number',shards:2})),policyConfigurationSignature(policy(defaultPolicySettings('sharding'))));
});

test('automatic policy signatures do not depend on an assumed id column',()=>{
 const settings=defaultPolicySettings('sharding');
 assert.equal(policyConfigurationSignature(policy(settings)),policyConfigurationSignature(policy({...settings,key:undefined})));
 assert.notEqual(policyConfigurationSignature(policy(settings)),policyConfigurationSignature(policy({...settings,strategy:'time',timeInterval:'month'})));
});
