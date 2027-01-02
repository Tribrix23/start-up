export const settingsSections = [
  { id: "general", label: "General" },
  { id: "infrastructure", label: "Infrastructure" },
  { id: "security", label: "Security" },
  { id: "keys", label: "API Keys" },
  { id: "integrations", label: "Integrations" },
] as const;

export function selectedSettingsIndex(params: Pick<URLSearchParams, "get">) {
  const option = params.get("option") ?? params.get("section");
  return Math.max(0, settingsSections.findIndex(section => section.id === option));
}

export function selectSettingsSection(index: number) {
  const url = new URL(window.location.href);
  url.searchParams.set("", "settings");
  url.searchParams.set("option", settingsSections[index].id);
  url.searchParams.delete("section");
  if (url.href !== window.location.href) {
    window.history.pushState(null, "", url.pathname + url.search + url.hash);
  }
}
