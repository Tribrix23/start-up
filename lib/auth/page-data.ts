import 'server-only';
import {headers} from 'next/headers';
import {frontend,readApi} from '../server-bridge';
import {database} from '../db';
import {normalizePreferences, type Preferences} from '../dashboard/appearance';
import {tokenHash} from './sessions';
import {configuredFactors} from './mfa';
import {avatarSources} from './avatar';

export async function loadPreferences(userId:string): Promise<Preferences & { avatarUrls?: string[] }> {
  if (frontend()) return readApi<Preferences & { avatarUrls?: string[] }>('/api/ssr/preferences',await headers());
  const saved=await database().query(`SELECT
    (SELECT settings FROM pollybase_account_preferences WHERE user_id=$1) AS settings,
    (SELECT subject FROM pollybase_oauth_identities WHERE user_id=$1 AND provider='github') AS github_id,
    (SELECT avatar_url FROM pollybase_google_identities WHERE user_id=$1 AND client_id=$2) AS google_picture`,
    [userId,process.env.GOOGLE_CLIENT_ID ?? '']);
  const {settings, github_id, google_picture}=saved.rows[0];
  return {...normalizePreferences(settings), avatarUrls: avatarSources(github_id, google_picture)};
}

type Factor = {email:string; emailSent:false} & Awaited<ReturnType<typeof configuredFactors>>;
export async function githubFactor(pending?:string,provider:'github'|'google'='github'):Promise<Factor|null> {
  if (!pending || !/^[a-f0-9]{64}$/.test(pending)) return null;
  if (frontend()) return readApi<Factor|null>('/api/ssr/'+provider,await headers());
  const row=(await database().query("SELECT u.id,u.email FROM pollybase_security_challenges c JOIN pollybase_users u ON u.id=c.user_id WHERE c.id=$1 AND c.purpose='login' AND c.expires_at>now() AND c.attempts<5",[tokenHash(pending)])).rows[0];
  return row ? {email:row.email,emailSent:false,...await configuredFactors(row.id)} : null;
}
