import assert from "node:assert/strict";
import test from "node:test";
import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import { sendDeviceAlert, sendVerificationEmail, EmailDeliveryError } from "../lib/email/brevo.ts";

process.env.BREVO_API_KEY = "test-key-never-sent";

test("Brevo uses the selected verified sender, branded HTML, and plain text", async t => {
  delete process.env.BREVO_SENDER_EMAIL;
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url, options });
    return Response.json(url.endsWith("/senders") ? { senders: [{ active: true, email: "verified@example.com" }] } : { messageId: "mock-message" });
  });
  await sendVerificationEmail("Alex", "recipient@example.com", "012345");
  assert.equal(requests.length, 2);
  const request = requests[1];
  assert.equal(request.url, "https://api.brevo.com/v3/smtp/email");
  assert.equal(request.options.headers["api-key"], "test-key-never-sent");
  const body = JSON.parse(request.options.body);
  assert.equal(body.sender.email, "verified@example.com");
  assert.equal(body.to[0].email, "recipient@example.com");
  assert.match(body.htmlContent, /012 345/);
  assert.doesNotMatch(body.htmlContent, /authenticate\/copy-code/);
  assert.match(body.textContent, /012345/);
});

test("device alerts give the owner a UTC sign-in time and recovery instructions", async t => {
  process.env.BREVO_SENDER_EMAIL = "verified@example.com";
  let body;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.brevo.com/v3/smtp/email");
    body = JSON.parse(options.body);
    return Response.json({messageId: "mock"});
  });
  const time = new Date("2026-10-01T08:00:00Z");
  await sendDeviceAlert("owner@example.com", "Chrome", "Windows", time);
  assert.deepEqual(body.to, [{email: "owner@example.com"}]);
  assert.ok(body.textContent.includes(time.toUTCString()));
  assert.match(body.textContent, /Chrome on Windows/);
  assert.match(body.textContent, /sign out all devices/);
  assert.doesNotMatch(body.textContent, /https?:|[a-f0-9]{64}/i);
});

test("ambiguous sender selection and provider failures do not report success or leak responses", async t => {
  delete process.env.BREVO_SENDER_EMAIL;
  t.mock.method(globalThis, "fetch", async () => Response.json({ senders: [{ active: true, email: "one@example.com" }, { active: true, email: "two@example.com" }] }));
  await assert.rejects(sendVerificationEmail("Alex", "recipient@example.com", "123456"), /BREVO_SENDER_EMAIL/);
  process.env.BREVO_SENDER_EMAIL = "verified@example.com";
  globalThis.fetch = async () => new Response("private provider details", { status: 401 });
  await assert.rejects(sendVerificationEmail("Alex", "recipient@example.com", "123456"), error => error instanceof EmailDeliveryError && !error.message.includes("private provider"));
});

test("IP blocking is distinguished from invalid keys without exposing provider details", async t => {
  process.env.BREVO_SENDER_EMAIL = "verified@example.com";
  t.mock.method(globalThis, "fetch", async () => Response.json({ code: "unauthorized", message: "We have detected you are using an unrecognised IP address 203.0.113.123" }, { status: 401 }));
  await assert.rejects(sendVerificationEmail("Alex", "recipient@example.com", "123456"), error => /Authorized IPs/.test(error.message) && !error.message.includes("203.0.113.123"));
  globalThis.fetch = async () => Response.json({ message: "Key not found" }, { status: 401 });
  await assert.rejects(sendVerificationEmail("Alex", "recipient@example.com", "123456"), /active Brevo API key/);
  globalThis.fetch = async () => Response.json({ message: "Forbidden" }, { status: 403 });
  await assert.rejects(sendVerificationEmail("Alex", "recipient@example.com", "123456"), /permissions/);
});

test("persistent verification expires codes, caps attempts, limits resends, and rejects reuse", { skip: !process.env.TEST_DATABASE_URL }, async t => {
  const admin = new Pool({ connectionString: process.env.TEST_DATABASE_URL, connectionTimeoutMillis: 5000 });
  const schema = `pollybase_test_${randomBytes(8).toString("hex")}`;
  assert.match(schema, /^pollybase_test_[a-f0-9]{16}$/);
  await admin.query(`CREATE SCHEMA "${schema}"`);
  const connection = new URL(process.env.TEST_DATABASE_URL);
  connection.searchParams.set("options", `-c search_path=${schema}`);
  process.env.DATABASE_URL = connection.href;
  process.env.BREVO_SENDER_EMAIL = "verified@example.com";
  const messages = [];
  let deliver = async options => {
    messages.push(JSON.parse(options.body));
    return Response.json({ messageId: "mock" });
  };
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.startsWith("https://api.pwnedpasswords.com/range/")) return new Response("A".repeat(35) + ":1");
    return deliver(options);
  });
  const { issueVerification: issueRegistration, confirmVerification } = await import("../lib/auth/email-verification.ts");
  const issueVerification = (firstName, email) => issueRegistration(firstName, email, { lastName: "Morgan", password: "Test-only-password-2026!" });
  const { database } = await import("../lib/db.ts");
  try {
    const token = await issueVerification("Alex", "first@example.com");
    const code = messages.at(-1).textContent.split("\n\n").find(line => /^\d{6}$/.test(line));
    await assert.rejects(issueVerification("Alex", "first@example.com"), error => error.status === 429);
    await assert.rejects(confirmVerification(token, code === "000000" ? "111111" : "000000"));
    await confirmVerification(token, code);
    await assert.rejects(confirmVerification(token, code));

    const expired = await issueVerification("Alex", "expired@example.com");
    const expiredCode = messages.at(-1).textContent.split("\n\n").find(line => /^\d{6}$/.test(line));
    await database().query("UPDATE pollybase_email_challenges SET expires_at = now() - interval '1 second' WHERE email = $1", ["expired@example.com"]);
    await assert.rejects(confirmVerification(expired, expiredCode));

    const limited = await issueVerification("Alex", "attempts@example.com");
    const limitedCode = messages.at(-1).textContent.split("\n\n").find(line => /^\d{6}$/.test(line));
    const wrong = limitedCode === "000000" ? "111111" : "000000";
    for (let index = 0; index < 5; index++) await assert.rejects(confirmVerification(limited, wrong));
    await assert.rejects(confirmVerification(limited, limitedCode));

    const concurrent = await issueVerification("Alex", "concurrent@example.com");
    const concurrentCode = messages.at(-1).textContent.split("\n\n").find(line => /^\d{6}$/.test(line));
    const results = await Promise.allSettled([confirmVerification(concurrent, concurrentCode), confirmVerification(concurrent, concurrentCode)]);
    assert.equal(results.filter(result => result.status === "fulfilled").length, 1);

    deliver = async () => new Response("mock rejection", { status: 400 });
    await assert.rejects(issueVerification("Alex", "failed@example.com"));
    const failed = await database().query("SELECT id FROM pollybase_email_challenges WHERE email = $1", ["failed@example.com"]);
    assert.equal(failed.rowCount, 0);
    const { tokenHash } = await import("../lib/auth/sessions.ts");
    const rateKey = `email:${tokenHash("failed@example.com")}`;
    const rejectedLimit = await database().query("SELECT sends FROM pollybase_email_send_limits WHERE id = $1", [rateKey]);
    assert.equal(rejectedLimit.rows[0].sends, 0);
    await assert.rejects(issueVerification("Alex", "failed@example.com"), error => error.status === 429 && error.retryAfter > 0 && error.retryAfter <= 60);
    await database().query("UPDATE pollybase_email_send_limits SET last_sent = now() - interval '61 seconds', sends = 5 WHERE id = $1", [rateKey]);
    await assert.rejects(issueVerification("Alex", "failed@example.com"), error => error.status === 429 && error.retryAfter > 60 && error.retryAfter <= 3600);
    await database().query("UPDATE pollybase_email_send_limits SET sends = 0 WHERE id = $1", [rateKey]);
    deliver = async () => { throw new Error("mock ambiguous network failure"); };
    await assert.rejects(issueVerification("Alex", "failed@example.com"));
    const ambiguousLimit = await database().query("SELECT sends FROM pollybase_email_send_limits WHERE id = $1", [rateKey]);
    assert.equal(ambiguousLimit.rows[0].sends, 1);
  } finally {
    await database().end();
    await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
    await admin.end();
  }
});
