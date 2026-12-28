import assert from "node:assert/strict";
import test from "node:test";
import { assessClusterPassword, clusterPasswordStrength, clusterStrengthLabels, minimumClusterStrength } from "../lib/clusters/password-policy.ts";

test("cluster creation requires High or Very high strength", () => {
  assert.deepEqual(clusterStrengthLabels.slice(minimumClusterStrength), ["High", "Very high"]);
  for (const [value, expected] of [
    ["", 0],
    ["short", 1],
    ["Password123!", 1],
    ["Ab4!yzAb4!yz", 1],
    ["            ", 1],
    ["BlueRiver78", 2],
    ["BlueRiver782", 3],
    ["BlueRiver782Moon", 4],
    ["velvetorbitfern", 3],
    ["QuietMountain42", 3],
    ["abcdefghijklmnop", 1],
    ["poiuytrewq123456", 2],
    ["Welcome123456789", 1],
    ["PollybaseAdmin123", 1],
    ["P@ssw0rd12345", 1],
    ["Abcdef123456", 2],
    ["Abc123Abc123Abc123", 1],
    ["velvetorbitfernmarblebay", 4],
    ["LimeGarden19" + " ".repeat(116), 3],
    ["LimeGarden19" + " ".repeat(117), 1],
    ["BlueRiver78!", 3],
    ["BlueRiver78!Moon", 4],
    ["lunar dawn sea trees", 3],
    ["lunar dawn sea trees sun", 4],
    ["blue moon           ", 2],
    ["壱弐参四五六七八九Aa3!", 3],
    ["BlueRiver78!" + "é".repeat(58), 1],
    ["BlueRiver78!" + "é".repeat(59), 1],
  ]) {
    assert.equal(clusterPasswordStrength(value), expected, value);
  }
});

test("the prompt explains the next step without requiring symbols", () => {
  assert.match(assessClusterPassword("").hint, /Symbols are optional/);
  assert.match(assessClusterPassword("BlueRiver78").hint, /1 more/);
  assert.match(assessClusterPassword("Password123456").hint, /common passwords/);
  assert.match(assessClusterPassword("abcdef".repeat(23)).hint, /128-byte/);
  assert.equal(assessClusterPassword("BlueRiver782").hint, "");
});
