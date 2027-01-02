// Endpoint references are persisted on clusters, remain stable on rename, and are not credentials.
export const endpointReferencePattern = /^pb-[a-f0-9]{32}$/;
// Enable each region only after its TLS listener has passed a connection test.
export function clusterSQLURL(clusterId: string, region: string, clientIP = '') {
  const previewIPs = process.env.POLLYBASE_SQL_PREVIEW_IPS;
  if (previewIPs !== undefined && (!clientIP || !previewIPs.split(',').some(ip => ip.trim() === clientIP))) return null;
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(clusterId) ||
      !region || !/^[a-z]{2}(?:-[a-z]+)+-\d+$/.test(region)) return null;
  const raw = process.env.POLLYBASE_SQL_DOMAINS;
  if (!raw) return null;
  try {
    const domains = JSON.parse(raw);
    const domain = domains?.[region];
    if (typeof domain !== 'string' || domain.length > 216 ||
        !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) return null;
    return `postgresql://pollybase:YOUR_CLUSTER_KEY@${clusterId}.${domain}:5432?sslmode=verify-full`;
  } catch {
    // A malformed optional SQL setting must not disable the HTTP endpoint.
    return null;
  }
}
export function endpointDomain() {
  const configured = process.env.CLUSTER_ENDPOINT_DOMAIN;
  const domain = configured ?? (process.env.NODE_ENV === 'production' ? 'pollybase.com' : 'localhost');
  if (!/^(?:localhost|[a-z0-9]+(?:[.-][a-z0-9]+)*)$/.test(domain)) throw new Error('Invalid CLUSTER_ENDPOINT_DOMAIN');
  return domain;
}
export function endpointURL(reference: string, appURL: string) {
  if (!endpointReferencePattern.test(reference)) throw new Error('Invalid endpoint reference');
  const domain = endpointDomain();
  // A configured custom domain can have wildcard routing provisioned by its
  // owner. App-hosting domains and local development use the existing route.
  if (!process.env.CLUSTER_ENDPOINT_DOMAIN || domain === 'localhost' || domain === 'vercel.app' || domain.endsWith('.vercel.app')) {
    return `${publicGatewayOrigin(appURL)}/api/gateway/${reference}`;
  }
  return `https://${reference}.${domain}`;
}

// Container/proxy request URLs may use a loopback host. Public SDK addresses
// must use the deployment's canonical frontend origin instead.
function publicGatewayOrigin(appURL:string) {
  const value=process.env.PUBLIC_ORIGIN?.trim();
  const origin=new URL(value||appURL);
  if (!['http:','https:'].includes(origin.protocol)||origin.username||origin.password||
      value&&(origin.origin!==value))throw new Error('Invalid public gateway origin');
  const host=origin.hostname.toLowerCase();
  const loopback=host==='localhost'||host.endsWith('.localhost')||host==='0.0.0.0'||host==='[::]'||host==='[::1]'||/^127\./.test(host);
  if(process.env.NODE_ENV==='production'&&(origin.protocol!=='https:'||loopback))throw new Error('Public gateway origin is not configured for production');
  return origin.origin;
}
export function endpointHostReference(host: string) {
  const hostname = host.toLowerCase().replace(/:\d+$/, '');
  const suffix = `.${endpointDomain()}`;
  if (!hostname.endsWith(suffix)) return null;
  const reference = hostname.slice(0, -suffix.length);
  return endpointReferencePattern.test(reference) ? reference : null;
}
