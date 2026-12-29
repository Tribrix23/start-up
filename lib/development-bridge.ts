// This setting is ignored by deployed builds. Credentials stay server-side.
export function developmentBridge() {
  const remote = process.env.POLLYBASE_DEV_REMOTE_ORIGIN;
  if (process.env.NODE_ENV !== 'development' || !remote) return;
  const local = new URL(process.env.PUBLIC_ORIGIN || '');
  const target = new URL(remote);
  if (!['localhost','127.0.0.1','[::1]'].includes(local.hostname) ||
      local.origin !== process.env.PUBLIC_ORIGIN || target.origin !== remote ||
      target.protocol !== 'https:' || target.username || target.password) {
    throw Error('Invalid development bridge origins');
  }
  return { local, target };
}

// The local renderer reads unprefixed names. The production API expects
// __Host- names even when the request comes from server-side rendering.
const localAuthName = /^(pollybase_(?:session|github|google))=/;
const remoteAuthName = /^__Host-(pollybase_(?:session|github|google))=/;

export function developmentRequestCookies(header: string) {
  if (!developmentBridge()) return header;
  const cookies = header.split(';').map(part => part.trim()).filter(Boolean);
  // Ignore stale prefixed cookies and never choose between duplicate sessions.
  const names = new Set<string>();
  for (const cookie of cookies) {
    const name = localAuthName.exec(cookie)?.[1];
    if (!name) continue;
    if (names.has(name)) throw Error('Ambiguous development auth cookie');
    names.add(name);
  }
  return cookies.filter(cookie => !remoteAuthName.test(cookie))
    .map(cookie => cookie.replace(localAuthName, '__Host-$1=')).join('; ');
}

export function developmentCookie(cookie: string) {
  const bridge = developmentBridge();
  if (!bridge) return cookie;
  // Secure host-only production cookies become host-only localhost cookies.
  let value = cookie.replace(remoteAuthName, '$1=').replace(/;\s*Domain=[^;]*/gi, '');
  if (bridge.local.protocol === 'http:') value = value.replace(/;\s*Secure\b/gi, '');
  return value;
}

export function developmentLocation(location: string) {
  const bridge = developmentBridge();
  if (!bridge) return location;
  const url = new URL(location, bridge.target);
  return url.origin === bridge.target.origin
    ? bridge.local.origin + url.pathname + url.search + url.hash
    : location;
}
