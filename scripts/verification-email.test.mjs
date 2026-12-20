import assert from "node:assert/strict";
import test from "node:test";
import { createVerificationEmail } from "../lib/email/verification.ts";

const example = { firstName: "Alex", email: "alex@example.com", code: "012345" };

test("verification emails preserve leading zeroes and include a plain-text alternative", () => {
  const email = createVerificationEmail(example);
  assert.match(email.html, /012 345/);
  assert.match(email.text, /012345/);
  assert.match(email.html, /https:\/\/pollybase\.vercel\.app\/pollybase-wordmark\.png/);
  assert.match(email.text, /10 minutes/);
  assert.doesNotMatch(email.html, /<script|<svg|fonts\.googleapis|cdn\.tailwindcss/);
  assert.doesNotMatch(email.html, /Verify email address<\/a>/);
  assert.doesNotMatch(email.html + email.text, /authenticate\/copy-code|Click the code|Open the code copy page/);
  assert.match(email.html, /user-select:all/);
});

test("untrusted personalization and link parameters cannot inject HTML", () => {
  const { html } = createVerificationEmail({ ...example, firstName: '<img src=x onerror="alert(1)">', email: "<script>bad</script>", verificationUrl: 'https://pollybase.vercel.app/verify?token=a&next="test"' });
  assert.match(html, /&lt;img/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>|<img src=x/);
  assert.match(html, /&amp;next=/);
  assert.match(html, /Verify email address<\/a>/);
});

test("invalid codes, expiry, and unsafe verification or legal links are rejected", () => {
  for (const code of ["12345", "1234567", "12a456"]) assert.throws(() => createVerificationEmail({ ...example, code }));
  for (const expiresInMinutes of [0, -1, 1.5, NaN]) assert.throws(() => createVerificationEmail({ ...example, expiresInMinutes }));
  for (const link of ["javascript:alert(1)", "http://example.com", "https://user:pass@example.com"]) {
    for (const field of ["verificationUrl", "termsUrl", "privacyUrl"]) assert.throws(() => createVerificationEmail({ ...example, [field]: link }));
  }
});
