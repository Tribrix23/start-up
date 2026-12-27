import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { Pool } from 'pg';
import { generateKeyPair, SignJWT, exportJWK, createLocalJWKSet } from 'jose';
import { googleConfiguration, verifyGoogleToken, beginGoogle, consumeGoogle, exchangeGoogle, resolveGoogle } from '../lib/auth/google.ts';

const clientId = 'fixture-client.apps.googleusercontent.com';
const issuer = 'https://accounts.google.com';
const { privateKey, publicKey } = await generateKeyPair('RS256');
const publicJwk = { ...await exportJWK(publicKey), kid: 'fixture', alg: 'RS256', use: 'sig' };
const localKeys = createLocalJWKSet({ keys: [publicJwk] });
function token(overrides = {}, key = privateKey) {
  return new SignJWT({ nonce: 'fixture-nonce', email: 'PERSON@example.invalid', email_verified: true, given_name: 'Alex', family_name: 'Morgan', ...overrides })
    .setProtectedHeader({ alg: 'RS256', kid: 'fixture' }).setIssuer(issuer).setAudience(clientId).setSubject('google-subject-123').setIssuedAt().setExpirationTime('5m').sign(key);
}

test('Google configuration requires credentials and an exact safe public origin', () => {
  const base = { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: 'fixture', PUBLIC_ORIGIN: 'https://pollybase.vercel.app', NODE_ENV: 'production' };
  assert.equal(googleConfiguration(base).redirectUri, 'https://pollybase.vercel.app/api/auth/google/callback');
  for (const update of [{ GOOGLE_CLIENT_ID: '' },{ GOOGLE_CLIENT_SECRET: '' },{ PUBLIC_ORIGIN: 'http://external.example' },{ PUBLIC_ORIGIN: 'https://evil@example.com' },{ PUBLIC_ORIGIN: 'https://example.com/' },{ PUBLIC_ORIGIN: 'https://example.com/path' }]) assert.throws(() => googleConfiguration({ ...base,...update }));
});

test('Google tokens require valid signatures, nonce, audience, issuer, dates and verified email', async () => {
  const picture = 'https://lh3.googleusercontent.com/a/fixture=s96-c';
  const valid = await token({ picture });
  const identity = await verifyGoogleToken(valid,'fixture-nonce',clientId,localKeys);
  assert.equal(identity.avatarUrl, picture);
  assert.equal((await verifyGoogleToken(await token(), 'fixture-nonce', clientId, localKeys)).avatarUrl, null);
  assert.equal(identity.subject,'google-subject-123'); assert.equal(identity.email,'person@example.invalid');
  await assert.rejects(verifyGoogleToken(valid,'wrong-nonce',clientId,localKeys));
  await assert.rejects(verifyGoogleToken(valid,'fixture-nonce','another-client',localKeys));
  for (const update of [{ email_verified: false },{ email_verified: 'true' },{ email: '' },{ azp: 'different-client' }]) await assert.rejects(verifyGoogleToken(await token(update),'fixture-nonce',clientId,localKeys));
  const wrongIssuer = await new SignJWT({ nonce:'fixture-nonce',email:'x@example.invalid',email_verified:true }).setProtectedHeader({alg:'RS256',kid:'fixture'}).setIssuer('https://evil.example').setAudience(clientId).setSubject('fixture').setIssuedAt().setExpirationTime('5m').sign(privateKey);
  await assert.rejects(verifyGoogleToken(wrongIssuer,'fixture-nonce',clientId,localKeys));
  const expired = await new SignJWT({nonce:'fixture-nonce'}).setProtectedHeader({alg:'RS256',kid:'fixture'}).setIssuer(issuer).setAudience(clientId).setSubject('fixture').setIssuedAt().setExpirationTime(Math.floor(Date.now()/1000)-60).sign(privateKey);
  await assert.rejects(verifyGoogleToken(expired,'fixture-nonce',clientId,localKeys));
  const other = await generateKeyPair('RS256');
  await assert.rejects(verifyGoogleToken(await token({},other.privateKey),'fixture-nonce',clientId,localKeys));
});

test('Google OAuth transactions, code exchange, signup, account separation and explicit linking', { skip: !process.env.TEST_DATABASE_URL }, async t => {
  const admin = new Pool({connectionString:process.env.TEST_DATABASE_URL});
  const schema = 'google_test_' + randomBytes(8).toString('hex'); await admin.query(`CREATE SCHEMA "${schema}"`);
  const uri = new URL(process.env.TEST_DATABASE_URL); uri.searchParams.set('options','-c search_path='+schema); process.env.DATABASE_URL=uri.href;
  Object.assign(process.env,{GOOGLE_CLIENT_ID:clientId,GOOGLE_CLIENT_SECRET:'mock-never-transmitted',PUBLIC_ORIGIN:'http://localhost:3000'});
  const {database} = await import('../lib/db.ts');
  const {tokenHash,createSession,findSession} = await import('../lib/auth/sessions.ts');
  const {factorRequired} = await import('../lib/auth/mfa.ts');
  try {
    const flow = await beginGoogle('register','https://evil.example'); const authorization = new URL(flow.url);
    assert.equal(authorization.origin,'https://accounts.google.com'); assert.equal(authorization.searchParams.get('scope'),'openid profile email');
    assert.equal(authorization.searchParams.get('code_challenge_method'),'S256'); assert.equal(authorization.searchParams.has('access_type'),false);
    const stored=(await database().query('SELECT * FROM pollybase_google_flows')).rows[0];
    assert.equal(stored.id,tokenHash(authorization.searchParams.get('state'))); assert.notEqual(stored.browser_hash,flow.browser);
    assert.equal(stored.return_to,null); assert.equal(authorization.searchParams.get('code_challenge'),createHash('sha256').update(stored.verifier).digest('base64url'));
    await assert.rejects(consumeGoogle(authorization.searchParams.get('state'),'a'.repeat(64)));
    const race=await Promise.allSettled([consumeGoogle(authorization.searchParams.get('state'),flow.browser),consumeGoogle(authorization.searchParams.get('state'),flow.browser)]);
    assert.equal(race.filter(item=>item.status==='fulfilled').length,1);
    const transaction=race.find(item=>item.status==='fulfilled').value;
    const expired=await beginGoogle('login'); await database().query("UPDATE pollybase_google_flows SET expires_at=now()-interval '1 second'");
    await assert.rejects(consumeGoogle(new URL(expired.url).searchParams.get('state'),expired.browser));
    const rotated=await beginGoogle('login'); process.env.GOOGLE_CLIENT_ID='changed.apps.googleusercontent.com';
    await assert.rejects(consumeGoogle(new URL(rotated.url).searchParams.get('state'),rotated.browser)); process.env.GOOGLE_CLIENT_ID=clientId;
    let exchanges=0;
    const idToken=await token({nonce:transaction.nonce,picture:'https://lh3.googleusercontent.com/a/first'});
    t.mock.method(globalThis,'fetch',async (input,options)=>{
      const url=String(input);
      if(url==='https://www.googleapis.com/oauth2/v3/certs')return Response.json({keys:[publicJwk]});
      assert.equal(url,'https://oauth2.googleapis.com/token'); exchanges++;
      assert.equal(options.redirect,'error'); assert.equal(options.body.get('code_verifier'),transaction.verifier);
      assert.equal(options.body.get('client_secret'),'mock-never-transmitted');
      return Response.json({id_token:idToken,access_token:'discarded-fixture-token'});
    });
    const identity=await exchangeGoogle('fixture-code',transaction); assert.equal(exchanges,1);
    const user=await resolveGoogle(identity,transaction);
    const photo = async id => (await database().query('SELECT avatar_url FROM pollybase_google_identities WHERE user_id=$1',[id])).rows[0].avatar_url;
    assert.equal(await photo(user),identity.avatarUrl);
    const updated='https://lh3.googleusercontent.com/a/updated';
    assert.equal(await resolveGoogle({...identity,email:'changed@example.invalid',avatarUrl:updated},{...transaction,intent:'login'}),user);
    assert.equal(await photo(user),updated);
    const session=await createSession(database(),user); assert.equal((await findSession(session.token)).id,user);
    await assert.rejects(resolveGoogle({...identity,subject:'different'},transaction),error=>error.status===409);
    await assert.rejects(resolveGoogle({...identity,subject:'unregistered',email:'new@example.invalid'},{...transaction,intent:'login'}),error=>error.status===404);
    assert.equal((await database().query('SELECT count(*)::int n FROM pollybase_users')).rows[0].n,1);
    const existing=randomUUID(); await database().query("INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,'existing@example.invalid','fixture')",[existing]);
    const unlinked={...identity,subject:'existing-google',email:'existing@example.invalid'};
    await assert.rejects(resolveGoogle(unlinked,transaction),error=>error.status===409);
    const linking={...transaction,intent:'link',link_user:existing,link_version:0};
    assert.equal(await resolveGoogle(unlinked,linking),existing);
    assert.equal(await photo(existing),identity.avatarUrl);
    await assert.rejects(resolveGoogle(identity,linking),error=>error.status===409);
    await database().query('UPDATE pollybase_users SET google_link_version=1 WHERE id=$1',[existing]);
    await assert.rejects(resolveGoogle(unlinked,linking),error=>error.status===409);
    assert.equal(await factorRequired(user),false);
    await database().query('INSERT INTO pollybase_mfa(user_id,email_enabled) VALUES($1,true)',[user]);
    assert.equal(await factorRequired(user),true);
  } finally { await database().end(); await admin.query(`DROP SCHEMA "${schema}" CASCADE`); await admin.end(); }
});
