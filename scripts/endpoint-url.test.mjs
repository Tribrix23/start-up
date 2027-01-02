import test from 'node:test';
import assert from 'node:assert/strict';
import {clusterSQLURL,endpointURL} from '../lib/clusters/endpoint.ts';
test('SQL URL uses only the enabled cluster region and has no database path',()=>{
 const previous=process.env.POLLYBASE_SQL_DOMAINS;
 const previousIPs=process.env.POLLYBASE_SQL_PREVIEW_IPS;
 const id='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
 const jp='ap-northeast-1', sg='ap-southeast-1';
 try {
  delete process.env.POLLYBASE_SQL_DOMAINS;
  delete process.env.POLLYBASE_SQL_PREVIEW_IPS;
  assert.equal(clusterSQLURL(id,jp),null);
  process.env.POLLYBASE_SQL_DOMAINS=JSON.stringify({[jp]:'jp.sql.example.org',[sg]:'sg.sql.example.org'});
  for(const [region,code] of [[jp,'jp'],[sg,'sg']]){
   assert.equal(clusterSQLURL(id,region),`postgresql://pollybase:YOUR_CLUSTER_KEY@${id}.${code}.sql.example.org:5432?sslmode=verify-full`);
  }
  assert.equal(clusterSQLURL('invalid',jp),null);
  assert.equal(clusterSQLURL(id,'eu-west-1'),null);
  process.env.POLLYBASE_SQL_PREVIEW_IPS='192.0.2.1';
  assert.equal(clusterSQLURL(id,jp),null);
  assert.equal(clusterSQLURL(id,sg,'192.0.2.2'),null);
  assert.ok(clusterSQLURL(id,sg,'192.0.2.1'));
  delete process.env.POLLYBASE_SQL_PREVIEW_IPS;
  process.env.POLLYBASE_SQL_DOMAINS=JSON.stringify({[jp]:'sql.example.org/other'});
  assert.equal(clusterSQLURL(id,jp),null);
  process.env.POLLYBASE_SQL_DOMAINS='{';
  assert.equal(clusterSQLURL(id,jp),null);
 } finally {
  if(previous===undefined)delete process.env.POLLYBASE_SQL_DOMAINS;
  else process.env.POLLYBASE_SQL_DOMAINS=previous;
  if(previousIPs===undefined)delete process.env.POLLYBASE_SQL_PREVIEW_IPS;
  else process.env.POLLYBASE_SQL_PREVIEW_IPS=previousIPs;
 }
});
const reference='pb-'+ 'a'.repeat(32);
test('generated endpoints work without wildcard DNS while preserving custom domains',()=>{
 const previous=process.env.CLUSTER_ENDPOINT_DOMAIN;
 const publicOrigin=process.env.PUBLIC_ORIGIN,nodeEnv=process.env.NODE_ENV;
 try{
  delete process.env.PUBLIC_ORIGIN;process.env.NODE_ENV='development';
  delete process.env.CLUSTER_ENDPOINT_DOMAIN;
  assert.equal(endpointURL(reference,'https://fixture.vercel.app/api/clusters/id/endpoint'),`https://fixture.vercel.app/api/gateway/${reference}`);
  process.env.CLUSTER_ENDPOINT_DOMAIN='fixture.vercel.app';
  assert.equal(endpointURL(reference,'https://fixture.vercel.app/'),`https://fixture.vercel.app/api/gateway/${reference}`);
  process.env.CLUSTER_ENDPOINT_DOMAIN='localhost';
  assert.equal(endpointURL(reference,'http://localhost:3001/'),`http://localhost:3001/api/gateway/${reference}`);
  process.env.CLUSTER_ENDPOINT_DOMAIN='gateway.example.com';
  assert.equal(endpointURL(reference,'https://example.com/'),`https://${reference}.gateway.example.com`);
  assert.throws(()=>endpointURL('invalid','https://example.com/'));
 }finally{for(const [key,value]of Object.entries({CLUSTER_ENDPOINT_DOMAIN:previous,PUBLIC_ORIGIN:publicOrigin,NODE_ENV:nodeEnv})){if(value===undefined)delete process.env[key];else process.env[key]=value}}
});

test('production SDK endpoints use the canonical public origin behind a container or bridge',()=>{
 const saved={CLUSTER_ENDPOINT_DOMAIN:process.env.CLUSTER_ENDPOINT_DOMAIN,PUBLIC_ORIGIN:process.env.PUBLIC_ORIGIN,NODE_ENV:process.env.NODE_ENV};
 try{
  delete process.env.CLUSTER_ENDPOINT_DOMAIN;
  process.env.NODE_ENV='production';process.env.PUBLIC_ORIGIN='https://fixture.vercel.app';
  for(const internal of ['http://localhost:3000/api/clusters/id/endpoint','https://localhost:3000/api/clusters/id/endpoint','http://127.0.0.1:3000/','https://api.example.com/']){
   assert.equal(endpointURL(reference,internal),`https://fixture.vercel.app/api/gateway/${reference}`);
  }
  for(const bad of ['https://localhost:3000','http://localhost:3000','https://127.0.0.1','https://[::1]','https://0.0.0.0','https://app.example.com/path','https://user@public.example.com']){
   process.env.PUBLIC_ORIGIN=bad;assert.throws(()=>endpointURL(reference,'https://app.example.com/'));
  }
  delete process.env.PUBLIC_ORIGIN;
  assert.throws(()=>endpointURL(reference,'https://localhost:3000/'));
  assert.equal(endpointURL(reference,'https://app.example.com/'),`https://app.example.com/api/gateway/${reference}`);
 }finally{for(const[key,value]of Object.entries(saved)){if(value===undefined)delete process.env[key];else process.env[key]=value}}
});
