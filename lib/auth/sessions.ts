import { idleSeconds } from "./idle-policy.ts";
import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { frontend, readApi } from "../server-bridge.ts";
import {sessionCookie,sessionLifetimeSeconds} from "./session-policy.ts";
import type { PoolClient } from "pg";
import { database } from "../db.ts";
import { ensureAuthSchema } from "./schema.ts";
import { hashPassword, verifyPassword } from "./passwords.ts";
import { VerificationError } from "./errors.ts";

export {sessionLifetimeSeconds,sessionCookie,sessionCookieOptions} from "./session-policy.ts";
export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

export type AuthenticatedUser = { id: string; email: string; firstName: string; lastName: string; goalAnswered: boolean; sourceAnswered: boolean; planSelected: boolean };
export function userDestination(user: AuthenticatedUser) {
  if (!user.goalAnswered || !user.sourceAnswered) return "/onboarding";
  return user.planSelected ? `/dashboard/${user.id}/cluster` : "/onboarding/pricing";
}

// All services already enforce expires_at. Only deliberate user activity renews it.
export async function recordActivity(token: string | undefined) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return false;
  await ensureAuthSchema();
  const result = await database().query(`UPDATE pollybase_sessions SET
    last_seen_at=now(), expires_at=least(now()+$2*interval '1 second',created_at+$3*interval '1 second')
    WHERE token_hash=$1 AND expires_at>now() AND last_seen_at>now()-$2*interval '1 second'
    AND created_at>now()-$3*interval '1 second' RETURNING user_id`,
    [tokenHash(token),idleSeconds,sessionLifetimeSeconds]);
  return result.rowCount === 1;
}

export async function createSession(client: Pick<PoolClient, "query">, userId: string) {
  const token = randomBytes(32).toString("hex");
  const result = await client.query("INSERT INTO pollybase_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + $3 * interval '1 second') RETURNING created_at + $4 * interval '1 second' AS expires_at", [tokenHash(token), userId, idleSeconds, sessionLifetimeSeconds]);
  await client.query("DELETE FROM pollybase_sessions WHERE expires_at < now()");
  return { token, expiresAt: result.rows[0].expires_at as Date };
}

export async function findSession(token: string | undefined): Promise<AuthenticatedUser | null> {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  if (frontend()) return readApi<AuthenticatedUser|null>('/api/ssr/session',new Headers({cookie:sessionCookie+'='+token}));
  await ensureAuthSchema();
  const result = await database().query(`WITH valid_session AS (
      SELECT user_id FROM pollybase_sessions WHERE token_hash=$1 AND expires_at>now()
      AND created_at>now()-$2 * interval '1 second'
      AND last_seen_at>now()-$3 * interval '1 second'
    ) SELECT u.id, u.email, p.first_name AS "firstName", p.last_name AS "lastName",
    (g.user_id IS NOT NULL) AS "goalAnswered", (r.user_id IS NOT NULL) AS "sourceAnswered", (pl.user_id IS NOT NULL) AS "planSelected"
    FROM valid_session s JOIN pollybase_users u ON u.id = s.user_id
    JOIN pollybase_profiles p ON p.user_id = u.id
    LEFT JOIN pollybase_onboarding_goals g ON g.user_id = u.id
    LEFT JOIN pollybase_onboarding_sources r ON r.user_id = u.id
    LEFT JOIN pollybase_user_plans pl ON pl.user_id = u.id
    `, [tokenHash(token),sessionLifetimeSeconds,idleSeconds]);
  return result.rows[0] ?? null;
}

export async function revokeSession(token: string | undefined) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return;
  await ensureAuthSchema();
  await database().query("DELETE FROM pollybase_sessions WHERE token_hash = $1", [tokenHash(token)]);
}

export async function loginWithPassword(email: string, password: string) {
  await ensureAuthSchema();
  const client = await database().connect();
  try {
    await client.query("BEGIN");
    // Reserve attempts before expensive password verification, across all app instances.
    for (const [id, maximum] of [["global", 1000], [`email:${tokenHash(email)}`, 10]] as const) {
      await client.query("INSERT INTO pollybase_login_limits (id, window_started) VALUES ($1, now()) ON CONFLICT DO NOTHING", [id]);
      const result = await client.query("SELECT attempts, window_started < now() - interval '15 minutes' AS reset FROM pollybase_login_limits WHERE id = $1 FOR UPDATE", [id]);
      if (!result.rows[0].reset && result.rows[0].attempts >= maximum) throw new VerificationError("Too many sign-in attempts. Try again in 15 minutes.", 429);
      await client.query("UPDATE pollybase_login_limits SET attempts = CASE WHEN $2 THEN 1 ELSE attempts + 1 END, window_started = CASE WHEN $2 THEN now() ELSE window_started END WHERE id = $1", [id, result.rows[0].reset]);
    }
    await client.query("DELETE FROM pollybase_login_limits WHERE window_started < now() - interval '1 day'");
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }

  const result = await database().query("SELECT id, password_hash FROM pollybase_users WHERE email = $1", [email]);
  const account = result.rows[0];
  const valid = account ? await verifyPassword(password, account.password_hash) : (await hashPassword(password), false);
  if (!valid) throw new VerificationError("Email or password is incorrect.", 401);
  return createSession(database(), account.id);
}
