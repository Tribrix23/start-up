import "server-only";

export const idleMinutes = Number(process.env.SESSION_IDLE_MINUTES ?? 30);
if (!Number.isInteger(idleMinutes) || idleMinutes < 5 || idleMinutes > 1440) {
  throw new Error("SESSION_IDLE_MINUTES must be an integer between 5 and 1440.");
}
export const idleSeconds = idleMinutes * 60;
