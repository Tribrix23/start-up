import assert from "node:assert/strict";
import test from "node:test";
import { meetsPasswordPolicy, passwordStrength } from "../lib/auth/password-policy.ts";

test("eight characters can meet Good strength; seven cannot", () => {
  assert.equal(meetsPasswordPolicy("Abcde12"), false);
  assert.equal(passwordStrength("Abcde123"), 3);
  assert.equal(meetsPasswordPolicy("Abcde123"), true);
});

test("length alone does not admit weak or fair passwords", () => {
  assert.equal(meetsPasswordPolicy("abcdefgh"), false);
  assert.equal(meetsPasswordPolicy("aaaaaaaaaaaaaaaa"), false);
  assert.equal(meetsPasswordPolicy("Ab12Ab12Ab12"), false);
  assert.equal(meetsPasswordPolicy(""), false);
});

test("Good and Strong passwords are admitted within the maximum length", () => {
  assert.equal(meetsPasswordPolicy("a-long-unique-phrase"), true);
  assert.equal(passwordStrength("Abcde12!"), 4);
  assert.equal(meetsPasswordPolicy("Abcde12!"), true);
  assert.equal(meetsPasswordPolicy("Abcde12!".repeat(17)), false);
});
