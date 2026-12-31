export const minimumPasswordLength = 12;
export const passwordPlaceholder = `Minimum ${minimumPasswordLength} characters`;
export const passwordHint = `Use at least ${minimumPasswordLength} characters. Try a few unrelated words and avoid repeated patterns.`;
export const minimumPasswordStrength = 3;
export const passwordStrengthLabels = ["", "Weak", "Fair", "Good", "Strong"] as const;

export function passwordStrength(password: string) {
  if (!password) return 0;
  const variety = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter(pattern => pattern.test(password)).length;
  const repetitive = new Set(password.toLowerCase()).size < 5 || /^(.{1,4})\1+$/.test(password);
  const length = Array.from(password).length;
  if (length < 8 || repetitive) return 1;
  if (length < minimumPasswordLength) return 2;
  if (length < 16 && variety < 4) return 3;
  return 4;
}

export function meetsPasswordPolicy(password: string) {
  return password.length <= 256 && passwordStrength(password) >= minimumPasswordStrength;
}
