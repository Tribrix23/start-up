import test from 'node:test';
import assert from 'node:assert/strict';
import {endpointURL} from '../lib/clusters/endpoint.ts';
const reference='pb-'+ 'a'.repeat(32);
test('generated endpoints work without wildcard DNS while preserving custom domains',()=>{
 const previous=process.env.CLUSTER_ENDPOINT_DOMAIN;
 try{
  delete process.env.CLUSTER_ENDPOINT_DOMAIN;
  assert.equal(endpointURL(reference,'https://pollybase.vercel.app/api/clusters/id/endpoint'),`https://pollybase.vercel.app/api/gateway/${reference}`);
  process.env.CLUSTER_ENDPOINT_DOMAIN='pollybase.vercel.app';
  assert.equal(endpointURL(reference,'https://pollybase.vercel.app/'),`https://pollybase.vercel.app/api/gateway/${reference}`);
  process.env.CLUSTER_ENDPOINT_DOMAIN='localhost';
  assert.equal(endpointURL(reference,'http://localhost:3001/'),`http://localhost:3001/api/gateway/${reference}`);
  process.env.CLUSTER_ENDPOINT_DOMAIN='gateway.example.com';
  assert.equal(endpointURL(reference,'https://example.com/'),`https://${reference}.gateway.example.com`);
  assert.throws(()=>endpointURL('invalid','https://example.com/'));
 }finally{if(previous===undefined)delete process.env.CLUSTER_ENDPOINT_DOMAIN;else process.env.CLUSTER_ENDPOINT_DOMAIN=previous}
});
