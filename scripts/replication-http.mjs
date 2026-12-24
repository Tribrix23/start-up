import assert from 'node:assert/strict';
import {randomUUID, randomBytes, createHash} from 'node:crypto';
import {Client} from 'pg';

if (!process.env.TEST_DATABASE_URL || !process.env.TEST_APP_URL) throw Error('Configure disposable-account HTTP test environment.');
const origin = new URL(process.env.TEST_APP_URL).origin;
assert.ok(['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
const db = new Client({connectionString: process.env.TEST_DATABASE_URL});
await db.connect();
const users = [randomUUID(), randomUUID()], cid = randomUUID();
const tokens = users.map(() => randomBytes(32).toString('hex'));
const hash = value => createHash('sha256').update(value).digest('hex');
const path = `/api/clusters/${cid}/replication`;
async function request(suffix = '', {user = 0, method = 'GET', body, csrf = true} = {}) {
  const response = await fetch(origin + path + suffix, {method, redirect: 'manual',
    headers: {...(user === null ? {} : {cookie: `pollybase_session=${tokens[user]}`}),
      ...(method === 'GET' ? {} : {'content-type': 'application/json', ...(csrf ? {origin} : {origin: 'https://foreign.example'})})},
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(90000)});
  const text = await response.text();
  let data; try { data = JSON.parse(text); } catch { data = {error: text.slice(0, 300)}; }
  return {status: response.status, data};
}
try {
  for (const [i, user] of users.entries()) {
    await db.query("INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,'replication-http-fixture')", [user, `${user}@example.invalid`]);
    await db.query("INSERT INTO pollybase_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '10 minutes')", [hash(tokens[i]), user]);
  }
  await db.query("INSERT INTO pollybase_clusters(id,user_id,name,plan,plan_status,password_hash,topology,audience) VALUES($1,$2,'replication-http','Developer','active','fixture','Mirrored','individual')", [cid, users[0]]);
  assert.equal((await request('', {user: null})).status, 401);
  assert.equal((await request('', {user: 1})).status, 404);
  let result = await request();
  assert.equal(result.status, 200, JSON.stringify(result.data));
  assert.deepEqual(result.data.jobs, []);
  assert.equal(result.data.limits.plan, 'Developer');
  assert.equal(result.data.limits.synchronous, false);
  assert.equal(result.data.limits.topologies, 1);
  for (const [plan, limit] of [['Pro', 5], ['Business Basic', 10], ['Business Pro', 20], ['Enterprise', 75]]) {
    await db.query("INSERT INTO pollybase_subscriptions(user_id,plan,topology_limit) VALUES($1,$2,$3) ON CONFLICT(user_id) DO UPDATE SET plan=EXCLUDED.plan,topology_limit=EXCLUDED.topology_limit", [users[0], plan, limit]);
    result = await request();
    assert.equal(result.status, 200);
    assert.equal(result.data.limits.synchronous, true);
    assert.equal(result.data.limits.lagAlerts, true);
    assert.equal(result.data.limits.topologies, limit);
    assert.ok(!JSON.stringify(result.data).includes('credentials'));
  }
  assert.equal((await request('/inspect', {method: 'POST', body: {policyId: randomUUID()}, csrf: false})).status, 403);
  assert.equal((await request('/inspect', {method: 'POST', body: {policyId: randomUUID()}})).status, 404);
  const promotion = '/' + randomUUID() + '/promote';
  const attempt = {method:'POST', body:{confirm:true, targetId:randomUUID(), table:'public.items'}};
  assert.equal((await request(promotion, {...attempt, user:null})).status, 401);
  assert.equal((await request(promotion, {...attempt, user:1})).status, 404);
  assert.equal((await request(promotion, {...attempt, csrf:false})).status, 403);
  assert.equal((await request(promotion, {...attempt, body:{...attempt.body, confirm:false}})).status, 400);
  assert.equal((await request(promotion, attempt)).status, 409);
  console.log('PASS: Replication HTTP authentication, ownership isolation, plan capabilities, cached status and cross-origin rejection.');
} finally {
  await db.query('DELETE FROM pollybase_users WHERE id=ANY($1::uuid[])', [users]);
  await db.end();
}
