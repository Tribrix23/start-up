import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { checkCompromisedPassword } from '../lib/auth/compromised.ts';

test('range lookup sends only a five-character prefix and ignores padding', async t => {
  const sample = 'test-only passphrase example';
  const digest = createHash('sha1').update(sample).digest('hex').toUpperCase();
  let payload = digest.slice(5) + ':0\r\n' + 'A'.repeat(35) + ':1';
  const mock = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.pwnedpasswords.com/range/' + digest.slice(0, 5));
    assert.equal(options.headers['Add-Padding'], 'true');
    assert.equal(options.body, undefined);
    return new Response(payload);
  });
  await checkCompromisedPassword(sample);
  payload = digest.slice(5) + ':12';
  await assert.rejects(checkCompromisedPassword(sample), /data breach/);
  payload = 'invalid response';
  await assert.rejects(checkCompromisedPassword(sample), { status: 503 });
  mock.mock.mockImplementation(async () => new Response(null, {status: 503}));
  await assert.rejects(checkCompromisedPassword(sample), { status: 503 });
});
