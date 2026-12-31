import assert from "node:assert/strict";
import test from "node:test";
import { randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { createVerificationEmail } from "../lib/email/verification.ts";

test("reset email has reset-specific content and no signup instructions", () => {
  const content = createVerificationEmail({ firstName: "Alex", email: "alex@example.com", code: "012345", purpose: "password-reset" });
  assert.match(content.subject, /Reset/);
  assert.match(content.html, /Your reset code/);
  assert.doesNotMatch(content.html, /thanks for signing up|start building your control plane|copy-code/);
  assert.match(content.text, /012345/);
});

test("reset codes expire, cap attempts, cannot be reused, replace the password, and revoke sessions", { skip: !process.env.TEST_DATABASE_URL }, async t => {
  const admin = new Pool({ connectionString: process.env.TEST_DATABASE_URL, connectionTimeoutMillis: 5000 });
  const schema = `pollybase_test_${randomBytes(8).toString("hex")}`;
  assert.match(schema, /^pollybase_test_[a-f0-9]{16}$/);
  await admin.query(`CREATE SCHEMA "${schema}"`);
  const connection = new URL(process.env.TEST_DATABASE_URL);
  connection.searchParams.set("options", `-c search_path=${schema}`);
  process.env.DATABASE_URL = connection.href;
  process.env.BREVO_API_KEY = "mock-key";
  process.env.BREVO_SENDER_EMAIL = "verified@example.com";
  const messages = [];
  t.mock.method(globalThis, "fetch", async (_url, options) => { if (String(_url).startsWith("https://api.pwnedpasswords.com/range/")) return new Response("A".repeat(35)+":3"); messages.push(JSON.parse(options.body)); return Response.json({ messageId: "mock" }); });
  const { database } = await import("../lib/db.ts");
  const { ensureAuthSchema } = await import("../lib/auth/schema.ts");
  const { hashPassword, verifyPassword } = await import("../lib/auth/passwords.ts");
  const { createSession, findSession } = await import("../lib/auth/sessions.ts");
  const { issuePasswordReset, completePasswordReset } = await import("../lib/auth/password-reset.ts");
  const newPassword = "Z4f!pT8vrain";
  const codeFromLastEmail = () => messages.at(-1).textContent.split("\n\n").find(line => /^\d{6}$/.test(line));
  async function seed(email) {
    const id = randomUUID();
    await database().query("INSERT INTO pollybase_users (id,email,password_hash) VALUES ($1,$2,$3)", [id, email, await hashPassword("Old-test-password-2026!")]);
    await database().query("INSERT INTO pollybase_profiles (user_id,first_name,last_name) VALUES ($1,'Alex','Morgan')", [id]);
    return id;
  }
  try {
    await ensureAuthSchema();
    const id = await seed("reset@example.com");
    const session = await createSession(database(), id);
    const token = await issuePasswordReset("reset@example.com");
    const code = codeFromLastEmail();
    await assert.rejects(issuePasswordReset("reset@example.com"), error => error.status === 429);
    await assert.rejects(completePasswordReset(token, code, "weak"));
    await assert.rejects(completePasswordReset(token, code === "000000" ? "111111" : "000000", newPassword));
    await completePasswordReset(token, code, newPassword);
    const updated = await database().query("SELECT password_hash FROM pollybase_users WHERE id=$1", [id]);
    assert.equal(await verifyPassword(newPassword, updated.rows[0].password_hash), true);
    assert.equal(await verifyPassword("Old-test-password-2026!", updated.rows[0].password_hash), false);
    assert.equal(await findSession(session.token), null);
    await assert.rejects(completePasswordReset(token, code, newPassword));

    await seed("expired@example.com");
    const expired = await issuePasswordReset("expired@example.com");
    const expiredCode = codeFromLastEmail();
    await database().query("UPDATE pollybase_password_resets SET expires_at=now()-interval '1 second' WHERE email='expired@example.com'");
    await assert.rejects(completePasswordReset(expired, expiredCode, newPassword));

    await seed("limited@example.com");
    const limited = await issuePasswordReset("limited@example.com");
    const limitedCode = codeFromLastEmail();
    for (let i=0;i<5;i++) await assert.rejects(completePasswordReset(limited, limitedCode === "000000" ? "111111" : "000000", newPassword));
    await assert.rejects(completePasswordReset(limited, limitedCode, newPassword));

    const count = messages.length;
    const unknown = await issuePasswordReset("unknown@example.com");
    assert.equal(messages.length, count);
    await assert.rejects(completePasswordReset(unknown, "123456", newPassword));

    await seed("concurrent@example.com");
    const concurrent = await issuePasswordReset("concurrent@example.com");
    const concurrentCode = codeFromLastEmail();
    const attempts = await Promise.allSettled([completePasswordReset(concurrent, concurrentCode, newPassword), completePasswordReset(concurrent, concurrentCode, newPassword)]);
    assert.equal(attempts.filter(result => result.status === "fulfilled").length, 1);
  } finally {
    await database().end();
    await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
    await admin.end();
  }
});
