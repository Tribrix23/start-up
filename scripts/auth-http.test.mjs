import assert from "node:assert/strict";
import test from "node:test";
import { createHash, randomBytes } from "node:crypto";
import { Pool } from "pg";
import { hashPassword } from "../lib/auth/passwords.ts";

test("HTTP verification creates a persistent login, saves onboarding, and revokes logout", { skip: !process.env.TEST_APP_URL || !process.env.TEST_DATABASE_URL }, async () => {
  const origin = new URL(process.env.TEST_APP_URL).origin;
  assert.ok(["localhost", "127.0.0.1"].includes(new URL(origin).hostname), "HTTP auth checks are restricted to the local application.");
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, connectionTimeoutMillis: 5000 });
  const token = randomBytes(32).toString("hex");
  const code = "482917";
  const email = `codex-http-check-${randomBytes(12).toString("hex")}@example.invalid`;
  const hash = value => createHash("sha256").update(value).digest("hex");
  async function post(path, body, cookie) {
    return fetch(origin + path, { method: "POST", headers: { origin, "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  }
  try {
    await pool.query("INSERT INTO pollybase_email_challenges (id, email, first_name, last_name, password_hash, code_hash, sent, expires_at) VALUES ($1, $2, 'HTTP', 'Test', $3, $4, true, now() + interval '10 minutes')", [hash(token), email, await hashPassword("Local-test-only-2026!"), hash(`${token}:${code}`)]);
    const verified = await post("/api/auth/email/verify", { code }, `pollybase_email_challenge=${token}`);
    assert.equal(verified.status, 200);
    assert.deepEqual(await verified.json(), { verified: true, redirect: "/onboarding" });
    const setCookie = verified.headers.getSetCookie().find(value => /^pollybase_session=/.test(value));
    assert.ok(setCookie);
    assert.match(setCookie, /Max-Age=604800/i);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=lax/i);
    assert.match(setCookie, /Expires=/i);
    const cookie = setCookie.split(";")[0];
    const session = await fetch(origin + "/api/auth/session", { headers: { cookie } });
    assert.equal(session.status, 200);
    const { user } = await session.json();
    assert.equal(user.email, email);
    assert.equal(user.firstName, "HTTP");
    assert.equal(user.lastName, "Test");
    assert.equal(user.password_hash, undefined);
    const wrongUserPath = await fetch(origin + "/dashboard/00000000-0000-0000-0000-000000000001/cluster", { headers: { cookie }, redirect: "manual" });
    assert.equal(wrongUserPath.status, 307);
    assert.match(wrongUserPath.headers.get("location"), /\/access-denied$/);
    const first = await post("/api/onboarding", { step: "goal", choice: "scaling" }, cookie);
    assert.equal(first.status, 200);
    const second = await post("/api/onboarding", { step: "source", choice: "github" }, cookie);
    assert.equal(second.status, 200);
    assert.equal((await second.json()).redirect, "/onboarding/pricing");
    const bypassPlan = await fetch(origin + `/dashboard/${user.id}/cluster`, { headers: { cookie }, redirect: "manual" });
    assert.equal(bypassPlan.status, 307);
    assert.ok(bypassPlan.headers.get("location").endsWith("/onboarding/pricing"));
    const unsupportedPlan = await post("/api/onboarding/plan", { plan: "pro", billing: "monthly" }, cookie);
    assert.equal(unsupportedPlan.status, 400);
    const selected = await post("/api/onboarding/plan", { plan: "developer", billing: "monthly" }, cookie);
    assert.equal(selected.status, 200);
    assert.equal((await selected.json()).redirect, "/onboarding/launch");
    const signedIn = await post("/api/auth/login", { email, password: "Local-test-only-2026!" });
    assert.equal(signedIn.status, 200);
    assert.equal((await signedIn.json()).redirect, "/onboarding/launch");
    const logout = await post("/api/auth/logout", {}, cookie);
    assert.equal(logout.status, 200);
    const revoked = await fetch(origin + "/api/auth/session", { headers: { cookie } });
    assert.equal(revoked.status, 401);
  } finally {
    await pool.query("DELETE FROM pollybase_email_challenges WHERE email = $1", [email]);
    await pool.query("DELETE FROM pollybase_users WHERE email = $1", [email]);
    await pool.end();
  }
});
