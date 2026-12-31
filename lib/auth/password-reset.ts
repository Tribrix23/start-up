import { checkCompromisedPassword } from "./compromised.ts";
import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { database } from "../db.ts";
import { ensureAuthSchema } from "./schema.ts";
import { tokenHash } from "./sessions.ts";
import { hashPassword } from "./passwords.ts";
import { meetsPasswordPolicy, passwordHint } from "./password-policy.ts";
import { VerificationError } from "./errors.ts";
import { reserveEmailSend } from "./email-rate-limit.ts";
import { EmailDeliveryError, sendVerificationEmail } from "../email/brevo.ts";

export const resetCookie = "pollybase_password_reset";
export const resetCookieOptions = { httpOnly: true, sameSite: "strict" as const, secure: process.env.NODE_ENV === "production", path: "/api/auth/password-reset", maxAge: 600 };

export async function issuePasswordReset(email: string) {
  await ensureAuthSchema();
  const token = randomBytes(32).toString("hex");
  const code = randomInt(0, 1000000).toString().padStart(6, "0");
  const id = tokenHash(token);
  let user: { id: string; first_name: string } | undefined;
  const client = await database().connect();
  try {
    await client.query("BEGIN");
    await reserveEmailSend(client, email);
    const result = await client.query("SELECT u.id, p.first_name FROM pollybase_users u JOIN pollybase_profiles p ON p.user_id = u.id WHERE u.email = $1", [email]);
    user = result.rows[0];
    await client.query("DELETE FROM pollybase_password_resets WHERE expires_at < now() - interval '1 day'");
    await client.query("INSERT INTO pollybase_password_resets (id, user_id, email, code_hash, expires_at, sent) VALUES ($1, $2, $3, $4, now() + interval '10 minutes', $5)", [id, user?.id ?? null, email, tokenHash(`${token}:${code}`), !user]);
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
  // Unknown addresses receive the same response and a dummy challenge, without email.
  if (!user) return token;
  try {
    await sendVerificationEmail(user.first_name, email, code, "password-reset");
    await database().query("UPDATE pollybase_password_resets SET sent = true WHERE id = $1", [id]);
  } catch (error) {
    await database().query("DELETE FROM pollybase_password_resets WHERE id = $1", [id]);
    // Keep public responses and request limits independent of whether an account exists.
    // Provider setup can be diagnosed with the development-only Brevo status endpoint.
    if (error instanceof EmailDeliveryError) return token;
    throw error;
  }
  return token;
}

export async function completePasswordReset(token: string, code: string, password: string) {
  if (!/^[a-f0-9]{64}$/.test(token) || !/^\d{6}$/.test(code)) throw new VerificationError("Enter the six-digit reset code.");
  if (!meetsPasswordPolicy(password)) throw new VerificationError(passwordHint);
  await ensureAuthSchema();
  const client = await database().connect();
  let inTransaction = false;
  try {
    await client.query("BEGIN"); inTransaction = true;
    const owner = await client.query("SELECT user_id FROM pollybase_password_resets WHERE id = $1", [tokenHash(token)]);
    const userId = owner.rows[0]?.user_id;
    // Serialize all reset codes for an account before locking a challenge.
    if (userId) await client.query("SELECT id FROM pollybase_users WHERE id = $1 FOR UPDATE", [userId]);
    const attempt = await client.query(`UPDATE pollybase_password_resets SET attempts = attempts + 1
      WHERE id = $1 AND sent AND consumed_at IS NULL AND expires_at > now() AND attempts < 5
      RETURNING code_hash = $2 AS matches`, [tokenHash(token), tokenHash(`${token}:${code}`)]);
    if (!userId || !attempt.rows[0]?.matches) {
      await client.query("COMMIT"); inTransaction = false;
      throw new VerificationError("That reset code is incorrect, expired, or has reached its attempt limit. Request a new code if needed.");
    }
    await checkCompromisedPassword(password);
    await client.query("UPDATE pollybase_users SET password_hash = $2 WHERE id = $1", [userId, await hashPassword(password)]);
    await client.query("UPDATE pollybase_password_resets SET consumed_at = now() WHERE user_id = $1 AND consumed_at IS NULL", [userId]);
    await client.query("DELETE FROM pollybase_sessions WHERE user_id = $1", [userId]);
    await client.query("COMMIT"); inTransaction = false;
  } catch (error) { if (inTransaction) await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
