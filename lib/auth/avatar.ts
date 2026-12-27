export function googleAvatarUrl(picture: unknown) {
  if (typeof picture !== "string" || picture.length > 2048) return null;
  try {
    const url = new URL(picture);
    if (url.origin !== "https://lh3.googleusercontent.com" || url.username || url.password ||
        !/^\/a-?\/[^/]+$/.test(url.pathname)) return null;
    return url.origin + url.pathname;
  } catch {
    return null;
  }
}

export function avatarSources(githubId: unknown, googlePicture: unknown) {
  const sources: string[] = [];
  if (typeof githubId === "string" && /^[1-9]\d{0,15}$/.test(githubId)) {
    sources.push(`https://avatars.githubusercontent.com/u/${githubId}?s=64`);
  }
  const google = googleAvatarUrl(googlePicture);
  if (google) sources.push(google);
  return sources;
}

const colors = ["#5145cc", "#14735e", "#a44514", "#8552b1", "#12668d", "#ae355e",
  "#38652e", "#305cbb", "#a53737", "#75572a", "#0e7077", "#644b9a"];

export function avatarFallback(id: string, firstName: string, email: string) {
  // Derive the color from the immutable account ID so it survives renames and device changes.
  let hash = 0;
  for (const char of id) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  const name = firstName.trim() || email.trim();
  const initial = Array.from(name.toUpperCase())[0] || "?";
  return { initial, color: colors[hash % colors.length] };
}
