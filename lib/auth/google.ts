import 'server-only';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { database } from '../db.ts';
import { ensureAuthSchema } from './schema.ts';
import { VerificationError } from './errors.ts';
import { tokenHash } from './sessions.ts';
import { hashPassword } from './passwords.ts';
import { dashboardReturnTo } from './navigation.ts';
import { googleAvatarUrl } from './avatar.ts';

export const googleCookie = process.env.NODE_ENV === 'production' ? '__Host-pollybase_google' : 'pollybase_google';
export const googleCookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/', maxAge: 600 };
export const googleMfaCookie = 'pollybase_google_mfa';
export const googleMfaCookieOptions = { ...googleCookieOptions, path: '/authenticate/google', maxAge: 300 };
export type GoogleFlow = { client_id: string; verifier: string; nonce: string; intent: 'login' | 'register' | 'link'; return_to: string | null; link_user: string | null; link_session_hash: string | null; link_version: string | number };
export type GoogleIdentity = { clientId: string; subject: string; email: string; firstName: string; lastName: string; avatarUrl: string | null };
const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'), { timeoutDuration: 5000, cooldownDuration: 30000 });

export function googleConfiguration(env: NodeJS.ProcessEnv = process.env) {
  const clientId = env.GOOGLE_CLIENT_ID, clientSecret = env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId) || !clientSecret) throw new VerificationError('Google sign-in is not configured yet. Use GitHub or email for now.', 503);
  const origin = env.PUBLIC_ORIGIN || (env.NODE_ENV !== 'production' ? 'http://localhost:3000' : '');
  try {
    const url = new URL(origin);
    if (url.origin !== origin || (url.protocol !== 'https:' && !(env.NODE_ENV !== 'production' && url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname)))) throw Error();
    return { origin, clientId, clientSecret, redirectUri: origin + '/api/auth/google/callback' };
  } catch { throw new VerificationError('Google sign-in configuration is unavailable.', 503); }
}

export async function beginGoogle(intent: GoogleFlow['intent'], returnTo?: unknown, link?: { userId: string; sessionToken: string }) {
  const config = googleConfiguration(); await ensureAuthSchema();
  if (intent === 'link' && !link) throw new VerificationError('Sign in before connecting Google.', 401);
  const limit = await database().query(`INSERT INTO pollybase_login_limits(id,window_started,attempts) VALUES('google:global',now(),1)
    ON CONFLICT(id) DO UPDATE SET attempts=CASE WHEN pollybase_login_limits.window_started<now()-interval '15 minutes' THEN 1 ELSE pollybase_login_limits.attempts+1 END,
    window_started=CASE WHEN pollybase_login_limits.window_started<now()-interval '15 minutes' THEN now() ELSE pollybase_login_limits.window_started END
    WHERE pollybase_login_limits.window_started<now()-interval '15 minutes' OR pollybase_login_limits.attempts<500 RETURNING id`);
  if (!limit.rowCount) throw new VerificationError('Too many Google sign-in attempts. Try again later.', 429);
  await database().query('DELETE FROM pollybase_google_flows WHERE expires_at<=now()');
  const state = randomBytes(32).toString('hex'), browser = randomBytes(32).toString('hex');
  const verifier = randomBytes(32).toString('base64url'), nonce = randomBytes(32).toString('hex');
  const version = link ? (await database().query('SELECT google_link_version FROM pollybase_users WHERE id=$1', [link.userId])).rows[0]?.google_link_version ?? 0 : 0;
  await database().query(`INSERT INTO pollybase_google_flows(id,client_id,browser_hash,verifier,nonce,intent,return_to,link_user,link_session_hash,link_version)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [tokenHash(state),config.clientId,tokenHash(browser),verifier,nonce,intent,dashboardReturnTo(returnTo),link?.userId ?? null,link ? tokenHash(link.sessionToken) : null,version]);
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({ client_id: config.clientId, redirect_uri: config.redirectUri, response_type: 'code', scope: 'openid profile email', state, nonce,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', prompt: 'select_account' }).toString();
  return { url: url.href, browser };
}

export async function consumeGoogle(state: string | null, browser: string | undefined): Promise<GoogleFlow> {
  const config = googleConfiguration();
  if (!state || !browser || !/^[a-f0-9]{64}$/.test(state) || !/^[a-f0-9]{64}$/.test(browser)) throw new VerificationError('Google sign-in expired. Start again.', 401);
  await ensureAuthSchema();
  const row = (await database().query('DELETE FROM pollybase_google_flows WHERE id=$1 AND client_id=$2 AND browser_hash=$3 AND expires_at>now() RETURNING *', [tokenHash(state),config.clientId,tokenHash(browser)])).rows[0];
  if (!row) throw new VerificationError('Google sign-in expired. Start again.', 401);
  return row;
}

export async function verifyGoogleToken(idToken: string, nonce: string, clientId: string, keySet: JWTVerifyGetKey = keys): Promise<GoogleIdentity> {
  const { payload } = await jwtVerify(idToken, keySet, { issuer: ['https://accounts.google.com','accounts.google.com'], audience: clientId, algorithms: ['RS256'], requiredClaims: ['sub','iat','exp','nonce'], clockTolerance: 5 });
  if (payload.nonce !== nonce || typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 255 || /[\u0000-\u0020\u007f]/.test(payload.sub)
    || typeof payload.iat !== 'number' || payload.iat > Date.now()/1000+60
    || (payload.azp !== undefined && payload.azp !== clientId) || (Array.isArray(payload.aud) && payload.aud.length > 1 && payload.azp !== clientId)) throw new VerificationError('Google could not verify your sign-in.',401);
  if (payload.email_verified !== true || typeof payload.email !== 'string' || payload.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) throw new VerificationError('Google did not provide a verified email address.',400);
  const clean = (value: unknown) => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,100) : '';
  const name = clean(payload.name).split(/\s+/);
  return { clientId, subject: payload.sub, email: payload.email.toLowerCase(), firstName: clean(payload.given_name) || name[0] || 'Google', lastName: clean(payload.family_name) || name.slice(1).join(' ') || 'User', avatarUrl: googleAvatarUrl(payload.picture) };
}

export async function exchangeGoogle(code: string, flow: GoogleFlow) {
  const config = googleConfiguration();
  if (!code || code.length > 4096 || /[\u0000-\u0020\u007f]/.test(code) || flow.client_id !== config.clientId) throw new VerificationError('Invalid Google sign-in response.',401);
  const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, code_verifier: flow.verifier, client_id: config.clientId, client_secret: config.clientSecret, redirect_uri: config.redirectUri }),
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000) });
  const result = await response.json();
  if (!response.ok || typeof result.id_token !== 'string' || result.id_token.length > 32768) throw new VerificationError('Google sign-in failed. Try again.',401);
  // Access/refresh tokens are not stored; identity scopes only, no Google API access.
  return verifyGoogleToken(result.id_token, flow.nonce, config.clientId);
}

export async function resolveGoogle(identity: GoogleIdentity, flow: GoogleFlow) {
  if (identity.clientId !== flow.client_id) throw new VerificationError('Google configuration changed. Start again.',401);
  const client = await database().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', ['google:'+identity.clientId+':'+identity.subject]);
    const existing = (await client.query('SELECT user_id FROM pollybase_google_identities WHERE client_id=$1 AND subject=$2', [identity.clientId,identity.subject])).rows[0];
    if (flow.intent === 'link') {
      if (!flow.link_user) throw new VerificationError('Sign in before connecting Google.',401);
      const user = (await client.query('SELECT google_link_version FROM pollybase_users WHERE id=$1 FOR UPDATE', [flow.link_user])).rows[0];
      if (!user || String(user.google_link_version) !== String(flow.link_version)) throw new VerificationError('Google connection was canceled. Start again.',409);
      if (existing && existing.user_id !== flow.link_user) throw new VerificationError('This Google account already belongs to another Pollybase account.',409);
      const own = (await client.query('SELECT subject FROM pollybase_google_identities WHERE client_id=$1 AND user_id=$2', [identity.clientId,flow.link_user])).rows[0];
      if (own && own.subject !== identity.subject) throw new VerificationError('A different Google account is already connected.',409);
      await client.query(`INSERT INTO pollybase_google_identities(client_id,subject,user_id,avatar_url) VALUES($1,$2,$3,$4)
        ON CONFLICT (client_id,subject) DO UPDATE SET avatar_url=EXCLUDED.avatar_url
        WHERE pollybase_google_identities.user_id=EXCLUDED.user_id`, [identity.clientId,identity.subject,flow.link_user,identity.avatarUrl]);
      await client.query('COMMIT'); return flow.link_user;
    }
    if (existing) {
      await client.query('UPDATE pollybase_google_identities SET avatar_url=$4 WHERE client_id=$1 AND subject=$2 AND user_id=$3 AND avatar_url IS DISTINCT FROM $4',
        [identity.clientId,identity.subject,existing.user_id,identity.avatarUrl]);
      await client.query('COMMIT'); return existing.user_id as string;
    }
    // Even a verified email is not permission to merge an existing account.
    if ((await client.query('SELECT id FROM pollybase_users WHERE email=$1', [identity.email])).rowCount) throw new VerificationError('Sign in with your original method, then connect Google in Account → Security.',409);
    if (flow.intent !== 'register') throw new VerificationError('Choose Sign up to create your Pollybase account with Google.',404);
    const userId = randomUUID();
    await client.query('INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,$3)', [userId,identity.email,await hashPassword(randomBytes(32).toString('hex'))]);
    await client.query('INSERT INTO pollybase_profiles(user_id,first_name,last_name) VALUES($1,$2,$3)', [userId,identity.firstName,identity.lastName]);
    await client.query('INSERT INTO pollybase_google_identities(client_id,subject,user_id,avatar_url) VALUES($1,$2,$3,$4)', [identity.clientId,identity.subject,userId,identity.avatarUrl]);
    await client.query('COMMIT'); return userId;
  } catch (error) {
    await client.query('ROLLBACK');
    if (error && typeof error === 'object' && 'code' in error && error.code === '23505') throw new VerificationError('This email or Google account is already registered. Use your original sign-in method.',409);
    throw error;
  } finally { client.release(); }
}
