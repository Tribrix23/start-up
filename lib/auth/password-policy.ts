export const minimumPasswordLength = 8;
export const minimumPasswordStrength = 3;
export const passwordStrengthLabels = ["", "Weak", "Fair", "Good", "Strong"] as const;

export function passwordStrength(password: string) {
  if (!password) return 0;
  const variety = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter(pattern => pattern.test(password)).length;
  const repetitive = new Set(password.toLowerCase()).size < 5 || /^(.{1,4})\1+$/.test(password);
  if (password.length < minimumPasswordLength || repetitive) return 1;
  if (password.length < 12 && variety < 3) return 2;
  if (password.length < 16 && variety < 4) return 3;
  return 4;
}

export function meetsPasswordPolicy(password: string) {
  return password.length >= minimumPasswordLength && password.length <= 128 && passwordStrength(password) >= minimumPasswordStrength;
}
