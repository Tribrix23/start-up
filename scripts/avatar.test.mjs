import assert from "node:assert/strict";
import test from "node:test";
import { avatarFallback, avatarSources } from "../lib/auth/avatar.ts";

test("linked photos are ordered GitHub, then Google, with missing providers omitted", () => {
  const google = "https://lh3.googleusercontent.com/a-/profile=s96-c";
  const github = "https://avatars.githubusercontent.com/u/123?s=64";
  assert.deepEqual(avatarSources("123", google), [github, google]);
  assert.deepEqual(avatarSources(null, google), [google]);
  assert.deepEqual(avatarSources("123", null), [github]);
  assert.deepEqual(avatarSources(null, null), []);
});

test("untrusted or malformed profile photos never become image sources", () => {
  for (const url of ["http://lh3.googleusercontent.com/a/x", "https://lh3.googleusercontent.com.evil.invalid/a/x",
    "https://user@lh3.googleusercontent.com/a/x", "https://lh3.googleusercontent.com/other/x", "invalid", 123]) {
    assert.deepEqual(avatarSources("123/a", url), []);
  }
});

test("the capital initial follows the name and the color follows the account", () => {
  const first = avatarFallback("user-1", " john", "a@example.invalid");
  assert.equal(first.initial, "J");
  const renamed = avatarFallback("user-1", "émile", "b@example.invalid");
  assert.equal(renamed.initial, "É");
  assert.equal(renamed.color, first.color);
  assert.notEqual(avatarFallback("user-2", "john", "").color, first.color);
  assert.equal(avatarFallback("user-2", "", "d@example.invalid").initial, "D");
});
