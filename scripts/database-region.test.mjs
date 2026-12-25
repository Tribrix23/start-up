import test from 'node:test';
import assert from 'node:assert/strict';
import {detectDatabaseRegion} from '../lib/clusters/database-region.ts';

test('detects regions only from provider-specific hostname formats',()=>{
 for(const [adapter,host,region] of [
  ['supabase','aws-1-eu-west-2.pooler.supabase.com','eu-west-2'],
  ['supabase','AWS-0-AP-SOUTHEAST-1.POOLER.SUPABASE.COM.','ap-southeast-1'],
  ['neon','ep-fixture-pooler.c-2.us-east-2.aws.neon.tech','us-east-2'],
  ['neon','ep-fixture.eastus2.azure.neon.tech','azure-eastus2'],
  ['postgres','database.cluster-abc.eu-central-1.rds.amazonaws.com','eu-central-1'],
  ['postgres','database.hash.cn-north-1.rds.amazonaws.com.cn','cn-north-1'],
 ])assert.equal(detectDatabaseRegion(adapter,host),region);
});
test('does not guess from direct Supabase hosts, Atlas, custom domains, or lookalikes',()=>{
 for(const [adapter,host] of [
  ['supabase','db.fixture.supabase.co'],['mongo','cluster0.abc.mongodb.net'],
  ['postgres','db-us-east-1.example.com'],['supabase','aws-1-eu-west-2.pooler.supabase.com.evil.example'],
  ['postgres','aws-1-eu-west-2.pooler.supabase.com'],['neon','ep-fixture.us-east-2.aws.neon.tech.evil.example'],
  ['supabase','postgresql://user:secret@aws-1-eu-west-2.pooler.supabase.com/db'],
 ])assert.equal(detectDatabaseRegion(adapter,host),null);
});
