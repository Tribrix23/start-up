/** Shared by the server-side dashboard, API proxy and development launcher.
 * @param {string} path
 */
export function backendURL(path) {
  const value = process.env.GO_BACKEND_URL?.trim();
  if (!value || !URL.canParse(value)) {
    throw new Error('Set GO_BACKEND_URL to the Go API origin in .env.local or the server environment.');
  }
  const base = new URL(value);
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password ||
      base.pathname !== '/' || base.search || base.hash) {
    throw new Error('GO_BACKEND_URL must be an HTTP(S) origin without credentials, path, query or fragment.');
  }
  const target = new URL(path, base);
  if (target.origin !== base.origin || target.username || target.password) {
    throw new Error('Invalid backend request path.');
  }
  return target;
}
