export type ThemePreference = "light" | "dark" | "system";
const key = "pollybase-theme";
const eventName = "pollybase-theme-change";

export function getThemeSnapshot() {
  let preference: ThemePreference = "system";
  try {
    const saved = window.localStorage.getItem(key);
    if (saved === "light" || saved === "dark" || saved === "system") preference = saved;
  } catch { /* Theme controls still work when browser storage is unavailable. */ }
  const resolved = preference === "system" ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : preference;
  return `${preference}:${resolved}`;
}

let temporaryPreference: ThemePreference | undefined;
export function readThemeSnapshot() {
  if (!temporaryPreference) return getThemeSnapshot();
  const resolved = temporaryPreference === "system" ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : temporaryPreference;
  return `${temporaryPreference}:${resolved}`;
}

export function setThemePreference(preference: ThemePreference) {
  temporaryPreference = preference;
  try { window.localStorage.setItem(key, preference); } catch { /* Keep the preference for this session. */ }
  document.documentElement.dataset.dashboardTheme = readThemeSnapshot().split(":")[1];
  window.dispatchEvent(new Event(eventName));
}

export function subscribeTheme(callback: () => void) {
  const system = window.matchMedia("(prefers-color-scheme: dark)");
  const storageChanged = () => { temporaryPreference = undefined; callback(); };
  window.addEventListener(eventName, callback);
  window.addEventListener("storage", storageChanged);
  system.addEventListener("change", callback);
  return () => {
    window.removeEventListener(eventName, callback);
    window.removeEventListener("storage", storageChanged);
    system.removeEventListener("change", callback);
  };
}

export const getServerThemeSnapshot = () => "system:light";
