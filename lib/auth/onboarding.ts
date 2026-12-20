import "server-only";
import { database } from "../db.ts";
import { onboardingGoals, onboardingSources } from "./onboarding-options.ts";
import { VerificationError } from "./errors.ts";
import { ensureAuthSchema } from "./schema.ts";

export async function saveOnboardingAnswer(userId: string, body: Record<string, unknown>) {
  await ensureAuthSchema();
  const step = body.step;
  if (step !== "goal" && step !== "source") throw new VerificationError("Choose a valid onboarding step.");
  const skipped = body.skipped === true;
  const options = step === "goal" ? onboardingGoals : onboardingSources;
  const choice = skipped ? null : typeof body.choice === "string" ? body.choice : null;
  if (!skipped && !options.some(option => option.value === choice)) throw new VerificationError("Choose an option to continue, or skip this question.");
  const detail = choice === "other" && typeof body.detail === "string" ? body.detail.trim() : null;
  if (detail && (detail.length > 500 || /\0/.test(detail))) throw new VerificationError("Keep additional details under 500 characters.");
  const client = await database().connect();
  try {
    await client.query("BEGIN");
    // Lock the user to serialize progress changes from multiple tabs.
    await client.query("SELECT id FROM pollybase_users WHERE id = $1 FOR UPDATE", [userId]);
    if (step === "source") {
      const previous = await client.query("SELECT user_id FROM pollybase_onboarding_goals WHERE user_id = $1", [userId]);
      if (!previous.rowCount) throw new VerificationError("Answer the first question before continuing.", 409);
    }
    const table = step === "goal" ? "pollybase_onboarding_goals" : "pollybase_onboarding_sources";
    await client.query(`INSERT INTO ${table} (user_id, choice, detail, skipped) VALUES ($1, $2, $3, $4)
      ON CONFLICT (user_id) DO NOTHING`, [userId, choice, detail || null, skipped]);
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
  return step === "goal" ? "/onboarding" : "/onboarding/pricing";
}

export async function selectDeveloperPlan(userId: string, body: Record<string, unknown>) {
  if (body.plan !== "developer" || (body.billing !== "monthly" && body.billing !== "annual")) throw new VerificationError("Choose the Developer plan to continue. Paid plans are not available yet.");
  await ensureAuthSchema();
  const client = await database().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT id FROM pollybase_users WHERE id = $1 FOR UPDATE", [userId]);
    const progress = await client.query("SELECT 1 FROM pollybase_onboarding_goals g JOIN pollybase_onboarding_sources s USING (user_id) WHERE g.user_id = $1", [userId]);
    if (!progress.rowCount) throw new VerificationError("Finish the onboarding questions before choosing a plan.", 409);
    const selected = await client.query("INSERT INTO pollybase_user_plans (user_id, plan, billing) VALUES ($1, 'developer', $2) ON CONFLICT (user_id) DO NOTHING RETURNING user_id", [userId, body.billing]);
    await client.query("COMMIT");
    return selected.rowCount ? "/onboarding/launch" : `/dashboard/${userId}/cluster`;
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
