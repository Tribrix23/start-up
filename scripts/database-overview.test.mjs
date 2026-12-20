import assert from 'node:assert/strict';
import test from 'node:test';
import { databaseSetupProgress } from '../lib/clusters/database-overview.ts';

function saved(id, status = 'connected', verifiedAt = '2026-12-20T12:00:00Z') {
  return { id, name: id, adapter: 'supabase', region: '', host: 'fixture.pooler.supabase.com', database: 'postgres', status, version: 'PostgreSQL', latencyMs: 42, verifiedAt };
}

test('empty and populated clusters derive setup progress from saved connections', () => {
  assert.deepEqual(databaseSetupProgress([]), { steps: [false, false, false, false], complete: 0, verified: 0 });
  assert.deepEqual(databaseSetupProgress([saved('first')]), { steps: [true, false, false, true], complete: 2, verified: 1 });
  assert.deepEqual(databaseSetupProgress([saved('first'), saved('second')]), { steps: [true, true, false, true], complete: 3, verified: 2 });
});

test('a failed retest cannot be displayed as all databases verified', () => {
  assert.deepEqual(databaseSetupProgress([saved('first'), saved('second', 'unreachable')]), { steps: [true, true, false, false], complete: 2, verified: 1 });
  assert.equal(databaseSetupProgress([saved('first', 'connected', '')]).steps[3], false);
});

test('disconnecting the last database returns the setup to its empty state', () => {
  const databases = [saved('first')];
  databases.splice(0, 1);
  assert.equal(databaseSetupProgress(databases).complete, 0);
});
