// Keep creation rules in sync with clusterPasswordLevel in the Go service.
// Existing cluster credentials are verified independently.
export const clusterStrengthLabels = ["", "Low", "Medium", "High", "Very high"] as const;
export const minimumClusterStrength = 3;
const guidance = "Use 12+ characters with mixed-case letters and a number, or 15+ varied characters. Symbols are optional.";
const common = /^(?:password|passwrd|pssword|psswrd|passcode|qwerty|letmein|welcome|admin|administrator|pollybase|changeme|iloveyou|abc|test|default|secret|login|monkey|dragon|football|sunshine|princess|superman|root)+$/;
const runs = ["abcdefghijklmnopqrstuvwxyz", "01234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm"]
  .flatMap(row => [row, Array.from(row).reverse().join("")]);

// Count repeated triples only once and discount long keyboard/alphabet runs.
// Only the estimate is simplified. The original secret is sent unchanged.
function effectiveLength(chars: string[]) {
  const seen = new Set<string>();
  let count = Math.min(chars.length, 2);
  for (let i = 2; i < chars.length; i++) {
    const triple = chars.slice(i - 2, i + 1).join("");
    if (seen.has(triple)) continue;
    seen.add(triple);
    if (i >= 4 && runs.some(row => row.includes(chars.slice(i - 4, i + 1).join("")))) continue;
    count++;
  }
  return count;
}

export function assessClusterPassword(secret: string) {
  if (!secret) return { level: 0, hint: guidance };
  if (secret.length > 128 || new TextEncoder().encode(secret).length > 128) {
    return { level: 1, hint: "Shorten the password to fit the 128-byte limit. Some characters use multiple bytes." };
  }
  const value = secret.replace(/^\p{White_Space}+|\p{White_Space}+$/gu, "");
  const folded = value.replace(/[A-Z]/g, c => c.toLowerCase());
  const chars = Array.from(folded);
  if (chars.length < 8) return { level: 1, hint: guidance };
  const words = folded.replace(/[0-9\p{P}\p{S}\p{White_Space}]/gu, "");
  const length = effectiveLength(chars);
  if (new Set(chars).size < 6 || common.test(words) || /^([\s\S]+)\1+$/u.test(folded) ||
      length < 8 || length * 2 < chars.length) {
    return { level: 1, hint: "Avoid common passwords, repeated text and predictable sequences. Try unrelated words." };
  }
  const mixed = /\p{Ll}/u.test(value) && /\p{Lu}/u.test(value) && /\p{Nd}/u.test(value);
  const required = mixed ? 12 : 15;
  if (length < required) {
    const remaining = required - length;
    const hint = length < chars.length
      ? "Replace repeated text or sequences with unrelated words. Symbols are optional."
      : "Add " + remaining + " more varied character" + (remaining === 1 ? "" : "s") + " to reach High. Symbols are optional.";
    return { level: 2, hint };
  }
  return { level: length >= (mixed ? 16 : 24) ? 4 : 3, hint: "" };
}

export function clusterPasswordStrength(secret: string) {
  return assessClusterPassword(secret).level;
}
