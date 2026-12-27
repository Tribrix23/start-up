import assert from "node:assert/strict";
import test from "node:test";
import { clusterPasswordStrength, clusterStrengthLabels, minimumClusterStrength } from "../lib/clusters/password-policy.ts";

test("cluster creation requires High or Very high strength", () => {
  assert.deepEqual(clusterStrengthLabels.slice(minimumClusterStrength), ["High", "Very high"]);
  for (const [value, expected] of [
    ["", 0],
    ["short", 1],
    ["Password123!", 1],
    ["Ab4!yzAb4!yz", 1],
    ["            ", 1],
    ["BlueRiver78", 2],
    ["BlueRiver782", 2],
    ["BlueRiver78!", 3],
    ["BlueRiver78!Moon", 4],
    ["lunar dawn sea trees", 3],
    ["lunar dawn sea trees sun", 4],
    ["blue moon           ", 2],
    ["壱弐参四五六七八九Aa3!", 3],
    ["BlueRiver78!" + "é".repeat(58), 4],
    ["BlueRiver78!" + "é".repeat(59), 1],
  ]) {
    assert.equal(clusterPasswordStrength(value), expected, value);
  }
});
