import 'server-only';
import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {TOTP,Secret} from 'otpauth';
import {database} from '../db.ts';
import {ensureAuthSchema} from './schema.ts';
import {verifyEmailFactor} from './email-factor.ts';
import {tokenHash} from './sessions.ts';
import {VerificationError} from './errors.ts';
let keyPromise:Promise<Buffer>|undefined;
function key(){return keyPromise??=(async()=>{if(process.env.MFA_ENCRYPTION_KEY){const value=Buffer.from(process.env.MFA_ENCRYPTION_KEY,'hex');if(value.length!==32)throw Error('Invalid MFA encryption key');return value;}if(process.env.NODE_ENV==='production')throw Error('MFA_ENCRYPTION_KEY required');await mkdir('.codex',{recursive:true});try{await writeFile('.codex/mfa-key',randomBytes(32),{flag:'wx',mode:0o600});}catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;}return readFile('.codex/mfa-key');})();}
export async function seal(secret:string){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',await key(),iv);const data=Buffer.concat([cipher.update(secret,'utf8'),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64');}
export async function unseal(value:string){const data=Buffer.from(value,'base64'),cipher=createDecipheriv('aes-256-gcm',await key(),data.subarray(0,12));cipher.setAuthTag(data.subarray(12,28));return Buffer.concat([cipher.update(data.subarray(28)),cipher.final()]).toString();}
export const totp=(secret:string)=>new TOTP({issuer:'Pollybase',algorithm:'SHA1',digits:6,period:30,secret:Secret.fromBase32(secret)});
export async function factorRequired(user:string){await ensureAuthSchema();const r=await database().query('SELECT EXISTS(SELECT 1 FROM pollybase_mfa WHERE user_id=$1 AND (enabled OR email_enabled)) OR EXISTS(SELECT 1 FROM pollybase_passkeys WHERE user_id=$1) AS required',[user]);return r.rows[0].required as boolean;}
export async function otp(user:string,code:string){
 const client=await database().connect();try{await client.query('BEGIN');const row=(await client.query('SELECT * FROM pollybase_mfa WHERE user_id=$1 FOR UPDATE',[user])).rows[0];let valid=false;
 if(row?.enabled&&/^\d{6}$/.test(code)){const delta=totp(await unseal(row.secret)).validate({token:code,window:1});const step=Math.floor(Date.now()/30000)+(delta??0);if(delta!==null&&step>Number(row.last_step)){await client.query('UPDATE pollybase_mfa SET last_step=$2 WHERE user_id=$1',[user,step]);valid=true;}}
 if(!valid){const result=await client.query('DELETE FROM pollybase_recovery_codes WHERE user_id=$1 AND code_hash=$2 RETURNING code_hash',[user,tokenHash(user+':'+code.trim().toLowerCase())]);valid=!!result.rowCount;}
 await client.query('COMMIT');return valid;}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}}
export async function recovery(user:string){const codes=Array.from({length:10},()=>randomBytes(16).toString('hex'));const client=await database().connect();try{await client.query('BEGIN');await client.query('DELETE FROM pollybase_recovery_codes WHERE user_id=$1',[user]);for(const code of codes)await client.query('INSERT INTO pollybase_recovery_codes(user_id,code_hash) VALUES($1,$2)',[user,tokenHash(user+':'+code)]);await client.query('COMMIT');return codes;}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}}
export const securityCookie='pollybase_security';
export const securityCookieOptions={httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict' as const,path:'/api/auth/security',maxAge:300};
export async function challenge(user:string,purpose:string,sessionHash?:string,value?:string){const token=randomBytes(32).toString('hex');await database().query("DELETE FROM pollybase_security_challenges WHERE expires_at<now()");await database().query('INSERT INTO pollybase_security_challenges(id,user_id,purpose,session_hash,challenge) VALUES($1,$2,$3,$4,$5)',[tokenHash(token),user,purpose,sessionHash??null,value??null]);return token;}
export async function takeChallenge(token:string|undefined,purpose:string){if(!token||!/^[a-f0-9]{64}$/.test(token))throw new VerificationError('Start verification again.',401);const row=(await database().query('UPDATE pollybase_security_challenges SET attempts=attempts+1 WHERE id=$1 AND purpose=$2 AND expires_at>now() AND attempts<5 RETURNING *',[tokenHash(token),purpose])).rows[0];if(!row)throw new VerificationError('Verification expired or attempt limit reached.',401);return row;}
const liveSession = `expires_at>now() AND created_at>now()-interval '720 hours'`;
const freshProof = `mfa_verified_at>now()-interval '5 minutes' AND mfa_verified_at BETWEEN created_at AND now()`;

export async function markVerified(token: string) {
  const result = await database().query(`UPDATE pollybase_sessions SET mfa_verified_at=now()
    WHERE token_hash=$1 AND ${liveSession}`, [tokenHash(token)]);
  if (!result.rowCount) throw new VerificationError('Sign in again.', 401);
}

export async function requireRecentFactor(user: string, token: string, enrolling = false) {
  const enabled = await factorRequired(user);
  if (!enabled && !enrolling) return;
  const proof = enabled ? freshProof : "created_at>now()-interval '5 minutes'";
  const result = await database().query(`SELECT 1 FROM pollybase_sessions
    WHERE token_hash=$1 AND user_id=$2 AND ${liveSession} AND ${proof}`, [tokenHash(token), user]);
  if (!result.rowCount) throw new VerificationError(enabled
    ? 'Verify MFA in Account Security before changing security settings.'
    : 'Sign in again and set up your first MFA method within five minutes.', 403);
}

type Removal = { method: 'email', cookie: string | undefined, code: string }
  | { method: 'authenticator' } | { method: 'passkey', id: string };

// The route verifies the current password for each of these actions.
export async function removeFactor(user: string, token: string, removal: Removal) {
  const hash = tokenHash(token);
  if (removal.method === 'email' && !await verifyEmailFactor(user, hash, 'disable', removal.cookie, removal.code)) {
    throw new VerificationError('Incorrect or expired email code. Request a new code to disable email MFA.');
  }
  const client = await database().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM pollybase_users WHERE id=$1 FOR UPDATE', [user]);
    const active = await client.query(`SELECT 1 FROM pollybase_sessions
      WHERE user_id=$1 AND token_hash=$2 AND ${liveSession}
      AND ($3::boolean OR (${freshProof})) FOR UPDATE`, [user, hash, removal.method === 'email']);
    if (!active.rowCount) throw new VerificationError('Verify MFA again in this session.', 403);
    const changed = removal.method === 'email'
      ? await client.query('UPDATE pollybase_mfa SET email_enabled=false WHERE user_id=$1 AND email_enabled', [user])
      : removal.method === 'passkey'
      ? await client.query('DELETE FROM pollybase_passkeys WHERE user_id=$1 AND id=$2', [user, removal.id])
      : await client.query('UPDATE pollybase_mfa SET enabled=false,secret=NULL WHERE user_id=$1 AND enabled', [user]);
    if (!changed.rowCount) throw new VerificationError('This MFA method is no longer registered.', 409);
    await client.query('UPDATE pollybase_mfa SET pending_secret=NULL,pending_until=NULL WHERE user_id=$1', [user]);
    await client.query('DELETE FROM pollybase_sessions WHERE user_id=$1 AND token_hash<>$2', [user, hash]);
    await client.query('UPDATE pollybase_sessions SET mfa_verified_at=NULL WHERE token_hash=$1', [hash]);
    await client.query('DELETE FROM pollybase_security_challenges WHERE user_id=$1', [user]);
    await client.query('DELETE FROM pollybase_mfa_email_codes WHERE user_id=$1', [user]);
    const remaining = await client.query(`SELECT FROM pollybase_mfa WHERE user_id=$1 AND (enabled OR email_enabled)
      UNION ALL SELECT FROM pollybase_passkeys WHERE user_id=$1`, [user]);
    if (!remaining.rowCount) {
      await client.query('DELETE FROM pollybase_recovery_codes WHERE user_id=$1', [user]);
      await client.query('UPDATE pollybase_mfa SET require_destructive=false WHERE user_id=$1', [user]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function securityLimit(user:string){const r=await database().query(`INSERT INTO pollybase_login_limits(id,window_started,attempts) VALUES($1,now(),1) ON CONFLICT(id) DO UPDATE SET attempts=CASE WHEN pollybase_login_limits.window_started<now()-interval '15 minutes' THEN 1 ELSE pollybase_login_limits.attempts+1 END,window_started=CASE WHEN pollybase_login_limits.window_started<now()-interval '15 minutes' THEN now() ELSE pollybase_login_limits.window_started END WHERE pollybase_login_limits.attempts<20 OR pollybase_login_limits.window_started<now()-interval '15 minutes' RETURNING id`,['mfa:'+user]);if(!r.rowCount)throw new VerificationError('Too many security attempts. Try again in 15 minutes.',429,900);}

export async function configuredFactors(user:string){
 await ensureAuthSchema();
 const row=(await database().query(`SELECT EXISTS(SELECT 1 FROM pollybase_mfa WHERE user_id=$1 AND enabled) AS authenticator, EXISTS(SELECT 1 FROM pollybase_mfa WHERE user_id=$1 AND email_enabled) AS email, EXISTS(SELECT 1 FROM pollybase_passkeys WHERE user_id=$1) AS passkey, EXISTS(SELECT 1 FROM pollybase_recovery_codes WHERE user_id=$1) AS recovery`,[user])).rows[0];
 return {authenticatorEnabled:!!row.authenticator,emailEnabled:!!row.email,passkeyEnabled:!!row.passkey,recoveryEnabled:!!row.recovery};
}
