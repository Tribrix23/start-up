import assert from 'node:assert/strict';
import test from 'node:test';
import {defaultPolicySettings,mergePolicyDrafts,policyConfigurationStatus,policyConfigurationSignature,policyConnectionIssue,shardPolicyWorking} from '../lib/clusters/topology.ts';

test('Policies includes saved drafts and browser drafts without activating or duplicating them',()=>{
 const active={id:'active',source:'a',target:'b',type:'sharding',name:'Active',description:''};
 const savedDraft={...active,id:'saved-draft',draft:true};
 const localDraft={...active,id:'local-draft',draft:false};
 const result=mergePolicyDrafts([active,savedDraft],[{...active,name:'Stale browser copy'},localDraft,localDraft]);
 assert.deepEqual(result,[active,savedDraft,{...localDraft,draft:true,localOnly:true}]);
 assert.equal(result.filter(edge=>edge.type==='sharding').length,3);
 assert.equal(result.filter(edge=>!edge.draft).length,1);
 assert.equal(localDraft.draft,false,'Reading drafts must not mutate browser state');
});

test('malformed browser storage cannot hide saved policies or create invalid cards',()=>{
 const saved=[{id:'a',source:'a',target:'b',type:'replication',name:'Saved',description:''}];
 for(const value of [null,{},'invalid',[null,{}, {id:'bad',type:'sharding'}], [{...saved[0],id:'bad',targets:[null]}]]){
  assert.deepEqual(mergePolicyDrafts(saved,value),saved);
 }
});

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
  assert.equal(!!policyConnectionIssue('routing',['supabase',managed]),managed==='pollybase');
  for(const type of ['resilience']){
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

test('a persisted blocked policy is saved, not an unsaved browser draft',()=>{
 const edge={id:'p',source:'a',target:'b',type:'sharding',draft:true,name:'Policy',description:''};
 const shared=[{id:'a',adapter:'pollybase',pollydbIsolation:'shared'},{id:'b',adapter:'pollybase',pollydbIsolation:'shared'}];
 assert.equal(policyConfigurationStatus(edge,true,shared).label,'Saved · Activation blocked');
 assert.match(policyConfigurationStatus(edge,true,shared).detail,/configuration is saved/);
 assert.equal(policyConfigurationStatus(edge,false,shared).label,'Unsaved draft');
 assert.equal(policyConfigurationStatus({...edge,source:'',target:''},true,shared).label,'Saved · Connections incomplete');
 assert.equal(policyConfigurationStatus({...edge,draft:false},true,shared.map(db=>({...db,pollydbIsolation:'ready'}))).label,'Saved');
});
