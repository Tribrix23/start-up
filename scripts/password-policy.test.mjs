import assert from "node:assert/strict";
import test from "node:test";
import { meetsPasswordPolicy, passwordStrength } from "../lib/auth/password-policy.ts";

test("a new password requires at least 12 code points and Good strength", () => {
  assert.equal(meetsPasswordPolicy("Abcde12!xyz"), false);
  assert.equal(passwordStrength("harbor quilt"), 3);
  assert.equal(meetsPasswordPolicy("harbor quilt"), true);
});

test("length alone does not admit weak or fair passwords", () => {
  assert.equal(meetsPasswordPolicy("abcdefgh"), false);
  assert.equal(meetsPasswordPolicy("aaaaaaaaaaaaaaaa"), false);
  assert.equal(meetsPasswordPolicy("Ab12Ab12Ab12"), false);
  assert.equal(meetsPasswordPolicy(""), false);
});

test("Good and Strong passwords are admitted within the maximum length", () => {
  assert.equal(meetsPasswordPolicy("a-long-unique-phrase"), true);
  assert.equal(passwordStrength("Abcde12!xyz3"), 4);
  assert.equal(meetsPasswordPolicy("Abcde12!xyz3"), true);
  assert.equal(meetsPasswordPolicy("Abcde12!xyz3".repeat(33)), false);
});

test("long passphrases and Unicode boundaries", () => {
  assert.equal(meetsPasswordPolicy("this is a long passphrase ".repeat(8)), true);
  assert.equal(meetsPasswordPolicy("Abc12!tide🚀"), false);
  assert.equal(meetsPasswordPolicy("Abcd12!tide🚀"), true);
  assert.equal(meetsPasswordPolicy("aB2#fG4!".repeat(32)), true);
  assert.equal(meetsPasswordPolicy("aB2#fG4!".repeat(32) + "x"), false);
});
