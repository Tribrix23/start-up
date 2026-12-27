import test from 'node:test';
import assert from 'node:assert/strict';
import {appearanceColors,defaultPreferences,normalizePreferences} from '../lib/dashboard/appearance.ts';
import {endpointHostReference,endpointURL} from '../lib/clusters/endpoint.ts';

test('a dashboard with no saved account preferences gets the defaults',()=>{
 assert.deepEqual(normalizePreferences(null),defaultPreferences);
});

test('saved preferences preserve zero values and normalize old or invalid settings',()=>{
 assert.equal(normalizePreferences({brightness:0,tint:100,sidebar:'Closed'}).brightness,0);
 assert.deepEqual(normalizePreferences(),defaultPreferences);
 assert.equal(normalizePreferences({brightness:NaN,contrast:-10,tint:150}).contrast,0);
 assert.equal(normalizePreferences({brightness:NaN,contrast:-10,tint:150}).tint,100);
});
test('all four appearance controls change actual palette properties in both themes',()=>{
 const effects={tint:['surface','text','border'],contrast:['text','border','muted'],brightness:['surface','canvas'],layerContrast:['subtle']};
 for(const dark of [false,true])for(const [key,roles] of Object.entries(effects)){
  const base=appearanceColors({...defaultPreferences,[key]:0},dark);
  const changed=appearanceColors({...defaultPreferences,[key]:100},dark);
  for(const role of roles) assert.notEqual(changed['--dashboard-'+role],base['--dashboard-'+role],`${key} should affect ${role} in ${dark?'dark':'light'} mode`);
  if(key==='layerContrast'){
   assert.equal(base['--dashboard-canvas'],base['--dashboard-surface']);
   assert.equal(changed['--dashboard-surface'],base['--dashboard-surface']);
   if(dark) assert.notEqual(changed['--dashboard-canvas'],changed['--dashboard-surface']);
   else assert.equal(changed['--dashboard-canvas'],changed['--dashboard-surface']);
  }
 }
});
test('the light dashboard stays white at default brightness and tint',()=>{
 for(const layerContrast of [0,50,100]){
  assert.equal(appearanceColors({...defaultPreferences,layerContrast},false)['--dashboard-canvas'],'rgb(255 255 255)');
 }
});
test('only exact provisioned endpoint host syntax matches',()=>{
 const ref='pb-'+'a'.repeat(32);
 const original=process.env.CLUSTER_ENDPOINT_DOMAIN;
 try{
  process.env.CLUSTER_ENDPOINT_DOMAIN='pollybase.com';
  assert.equal(endpointURL(ref,'http://localhost:3000'),`https://${ref}.pollybase.com`);
  assert.equal(endpointHostReference(ref+'.pollybase.com'),ref);
  for(const host of [ref+'.pollybase.com.attacker.test','pollybase.com','www.pollybase.com',ref+'.localhost',ref+'.extra.pollybase.com'])assert.equal(endpointHostReference(host),null);
  process.env.CLUSTER_ENDPOINT_DOMAIN='localhost';
  assert.equal(endpointURL(ref,'http://localhost:3000'),`http://localhost:3000/api/gateway/${ref}`);
  assert.equal(endpointHostReference(ref+'.localhost:3000'),ref);
 }finally{if(original===undefined)delete process.env.CLUSTER_ENDPOINT_DOMAIN;else process.env.CLUSTER_ENDPOINT_DOMAIN=original;}
});
