// Keep creation rules in sync with clusterPasswordLevel in the Go service.
// Existing cluster credentials are verified independently.
export const clusterStrengthLabels = ["", "Low", "Medium", "High", "Very high"] as const;
export const minimumClusterStrength = 3;

export function clusterPasswordStrength(secret: string) {
  if (!secret) return 0;
  if (secret.length > 128 || new TextEncoder().encode(secret).length > 128) return 1;
  const value = secret.replace(/^\p{White_Space}+|\p{White_Space}+$/gu, "");
  const length = Array.from(value).length;
  if (length < 8 || new Set(value).size < 6 || /^([\s\S]+)\1+$/u.test(value) ||
      /^(?:password|qwerty|letmein|welcome|admin|pollybase)[^a-z]*$/i.test(value)) return 1;

  const kinds = [/\p{Ll}/u, /\p{Lu}/u, /\p{Nd}/u, /[\p{P}\p{S}]/u];
  if (length >= 12 && kinds.every(pattern => pattern.test(value))) return length >= 16 ? 4 : 3;
  if (length >= 20 && /\p{L}/u.test(value) && /[\p{P}\p{S}\p{White_Space}]/u.test(value)) {
    return length >= 24 ? 4 : 3;
  }
  return 2;
}
