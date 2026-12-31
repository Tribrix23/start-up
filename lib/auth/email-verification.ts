import { checkCompromisedPassword } from "./compromised.ts";
import "server-only";
import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { database } from "../db.ts";
import { EmailDeliveryError, sendVerificationEmail } from "../email/brevo.ts";
import { ensureAuthSchema } from "./schema.ts";
import { hashPassword } from "./passwords.ts";
import { meetsPasswordPolicy, passwordHint } from "./password-policy.ts";
import { createSession } from "./sessions.ts";
import { VerificationError } from "./errors.ts";
import { reserveEmailSend, refundEmailSend, type EmailReservation } from "./email-rate-limit.ts";
export { VerificationError } from "./errors.ts";

export const verificationCookie = "pollybase_email_challenge";
export const verificationCookieOptions = { httpOnly: true, sameSite: "strict" as const, secure: process.env.NODE_ENV === "production", path: "/api/auth/email", maxAge: 600 };
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export async function issueVerification(firstName: string, email: string, registration?: { lastName: string; password: string }, previousToken?: string) {
  await ensureAuthSchema();
  let lastName: string;
  let passwordHash: string | undefined;
  if (registration) {
    lastName = registration.lastName.trim();
    if (!lastName || lastName.length > 100 || /[\r\n\0]/.test(lastName) || !meetsPasswordPolicy(registration.password)) throw new VerificationError("Enter your last name. " + passwordHint);
  } else {
    if (!previousToken || !/^[a-f0-9]{64}$/.test(previousToken)) throw new VerificationError("Return to signup and enter your account details.");
    const previous = await database().query("SELECT last_name, password_hash FROM pollybase_email_challenges WHERE id = $1 AND email = $2 AND verified_at IS NULL", [hash(previousToken), email]);
    if (!previous.rows[0]?.password_hash || !previous.rows[0]?.last_name) throw new VerificationError("Return to signup and enter your account details.");
    lastName = previous.rows[0].last_name;
    passwordHash = previous.rows[0].password_hash;
  }
  const token = randomBytes(32).toString("hex");
  const code = randomInt(0, 1000000).toString().padStart(6, "0");
  const id = hash(token);
  let reservations: EmailReservation[] = [];
  const client = await database().connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query("SELECT id FROM pollybase_users WHERE email = $1", [email]);
    if (existing.rowCount) throw new VerificationError("An account with this email already exists. Please sign in.", 409);
    reservations = await reserveEmailSend(client, email);
    await client.query("DELETE FROM pollybase_email_challenges WHERE expires_at < now() - interval '1 day'");
    await client.query("DELETE FROM pollybase_email_send_limits WHERE last_sent < now() - interval '1 day'");
    if (registration) await checkCompromisedPassword(registration.password);
    passwordHash ??= await hashPassword(registration!.password);
    await client.query("INSERT INTO pollybase_email_challenges (id, email, first_name, last_name, password_hash, code_hash, expires_at) VALUES ($1, $2, $3, $4, $5, $6, now() + interval '10 minutes')", [id, email, firstName, lastName, passwordHash, hash(`${token}:${code}`)]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }

  let accepted = false;
  try {
    await sendVerificationEmail(firstName, email, code);
    accepted = true;
    await database().query("UPDATE pollybase_email_challenges SET sent = true WHERE id = $1", [id]);
  } catch (error) {
    await database().query("DELETE FROM pollybase_email_challenges WHERE id = $1", [id]);
    // Refund definitive provider/configuration rejections, keeping the short cooldown.
    // Ambiguous network failures can have delivered an email, so keep their reservation.
    if (!accepted && error instanceof EmailDeliveryError && error.rejected) {
      await refundEmailSend(reservations);
    }
    throw error;
  }
  return token;
}

export async function confirmVerification(token: string, code: string) {
  if (!/^[a-f0-9]{64}$/.test(token) || !/^\d{6}$/.test(code)) throw new VerificationError("Enter a valid six-digit code.");
  await ensureAuthSchema();
  const client = await database().connect();
  let inTransaction = false;
  try {
    await client.query("BEGIN"); inTransaction = true;
    // One atomic update consumes an attempt and prevents concurrent code reuse.
    const result = await client.query(`
    UPDATE pollybase_email_challenges
    SET attempts = attempts + 1,
        verified_at = CASE WHEN code_hash = $2 THEN now() ELSE NULL END
    WHERE id = $1 AND sent = true AND verified_at IS NULL
      AND expires_at > now() AND attempts < 5
    RETURNING verified_at, email, first_name, last_name, password_hash
    `, [hash(token), hash(`${token}:${code}`)]);
    const challenge = result.rows[0];
    if (!challenge?.verified_at) {
      await client.query("COMMIT"); inTransaction = false;
      throw new VerificationError("That code is incorrect, expired, or has reached its attempt limit. Request a new code if needed.");
    }
    if (!challenge.password_hash || !challenge.last_name) throw new VerificationError("Return to signup to create your account with your name and password.");
    const userId = randomUUID();
    await client.query("INSERT INTO pollybase_users (id, email, password_hash) VALUES ($1, $2, $3)", [userId, challenge.email, challenge.password_hash]);
    await client.query("INSERT INTO pollybase_profiles (user_id, first_name, last_name) VALUES ($1, $2, $3)", [userId, challenge.first_name, challenge.last_name]);
    await client.query("UPDATE pollybase_email_challenges SET user_id = $2, password_hash = NULL WHERE id = $1", [hash(token), userId]);
    const session = await createSession(client, userId);
    await client.query("COMMIT"); inTransaction = false;
    return session;
  } catch (error) {
    if (inTransaction) await client.query("ROLLBACK");
    if (error && typeof error === "object" && "code" in error && error.code === "23505") throw new VerificationError("An account with this email already exists. Please sign in.", 409);
    throw error;
  } finally { client.release(); }
}
