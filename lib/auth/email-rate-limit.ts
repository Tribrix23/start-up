import "server-only";
import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { database } from "../db.ts";
import { VerificationError } from "./errors.ts";

export type EmailReservation = { key: string; window: string };
export async function reserveEmailSend(client: PoolClient, email: string) {
  const reservations: EmailReservation[] = [];
  const emailKey = createHash("sha256").update(email).digest("hex");
  for (const [key, maximum, interval] of [["global", 200, 0], [`email:${emailKey}`, 5, 60000]] as const) {
    await client.query("INSERT INTO pollybase_email_send_limits (id, window_started, last_sent, sends) VALUES ($1, now(), to_timestamp(0), 0) ON CONFLICT DO NOTHING", [key]);
    const result = await client.query("SELECT *, now() AS db_now FROM pollybase_email_send_limits WHERE id = $1 FOR UPDATE", [key]);
    const row = result.rows[0];
    const now = new Date(row.db_now).getTime();
    const fresh = now - new Date(row.window_started).getTime() >= 3600000;
    const cooldown = Math.max(0, interval - (now - new Date(row.last_sent).getTime()));
    const quotaWait = !fresh && row.sends >= maximum ? new Date(row.window_started).getTime() + 3600000 - now : 0;
    const retryAfter = Math.ceil(Math.max(cooldown, quotaWait) / 1000);
    if (retryAfter > 0) throw new VerificationError(`Please wait ${retryAfter < 60 ? `${retryAfter} seconds` : `${Math.ceil(retryAfter / 60)} minutes`} before requesting another code.`, 429, retryAfter);
    const reserved = await client.query("UPDATE pollybase_email_send_limits SET window_started = CASE WHEN $2 THEN now() ELSE window_started END, sends = CASE WHEN $2 THEN 1 ELSE sends + 1 END, last_sent = now() WHERE id = $1 RETURNING window_started::text AS window_started", [key, fresh]);
    reservations.push({ key, window: reserved.rows[0].window_started });
  }
  return reservations;
}

export async function refundEmailSend(reservations: EmailReservation[]) {
  const client = await database().connect();
  try {
    await client.query("BEGIN");
    for (const reservation of reservations) await client.query("UPDATE pollybase_email_send_limits SET sends = greatest(0, sends - 1) WHERE id = $1 AND window_started = $2", [reservation.key, reservation.window]);
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
