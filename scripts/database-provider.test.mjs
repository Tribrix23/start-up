import assert from 'node:assert/strict';
import test from 'node:test';
import { databaseProviderError } from '../lib/clusters/database-provider.ts';

test('hosted endpoints must match the selected provider', () => {
  for (const [provider, host] of [
    ['supabase', 'db.fixture.supabase.co'],
    ['supabase', 'aws-1-eu-west-2.pooler.supabase.com'],
    ['neon', 'ep-fixture.eu-west-2.aws.neon.tech'],
    ['mongo', 'cluster.mongodb.net'],
  ]) {
    assert.equal(databaseProviderError(provider, host), null);
    assert.ok(databaseProviderError('postgres', host));
  }
});

test('provider suffix checks reject lookalikes and accept DNS casing', () => {
  assert.ok(databaseProviderError('supabase', 'db.fixture.supabase.co.evil.example'));
  assert.ok(databaseProviderError('supabase', 'evilpooler.supabase.com'));
  assert.equal(databaseProviderError('supabase', 'DB.FIXTURE.SUPABASE.CO.'), null);
  assert.equal(databaseProviderError('postgres', 'custom.example.com'), null);
  assert.equal(databaseProviderError('postgres', 'fixture.eu-west-2.rds.amazonaws.com'), null);
});
