// Endpoint references are persisted on clusters, remain stable on rename, and are not credentials.
export const endpointReferencePattern = /^pb-[a-f0-9]{32}$/;
export function endpointDomain() {
  const configured = process.env.CLUSTER_ENDPOINT_DOMAIN;
  const domain = configured ?? (process.env.NODE_ENV === 'production' ? 'pollybase.com' : 'localhost');
  if (!/^(?:localhost|[a-z0-9]+(?:[.-][a-z0-9]+)*)$/.test(domain)) throw new Error('Invalid CLUSTER_ENDPOINT_DOMAIN');
  return domain;
}
export function endpointURL(reference: string, appURL: string) {
  if (!endpointReferencePattern.test(reference)) throw new Error('Invalid endpoint reference');
  const domain = endpointDomain();
  return domain === 'localhost' ? `http://${reference}.localhost:${new URL(appURL).port || '3000'}` : `https://${reference}.${domain}`;
}
export function endpointHostReference(host: string) {
  const hostname = host.toLowerCase().replace(/:\d+$/, '');
  const suffix = `.${endpointDomain()}`;
  if (!hostname.endsWith(suffix)) return null;
  const reference = hostname.slice(0, -suffix.length);
  return endpointReferencePattern.test(reference) ? reference : null;
}
