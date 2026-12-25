export function requestRejection(request: Request, status: 403 | 421, message = 'Forbidden') {
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  return new URL(request.url).pathname.startsWith('/api/')
    ? Response.json({ error: message }, { status, headers })
    : new Response(message, { status, headers });
}

export function securityHeaders(nonce: string, development: boolean) {
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    "script-src-attr 'none'",
    // The animation components update inline CSS properties and transforms.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${development ? " ws: wss:" : ""}`,
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(!development ? ["upgrade-insecure-requests"] : []),
  ].join("; ");

  return {
    "Content-Security-Policy": policy,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "X-DNS-Prefetch-Control": "off",
    "Cross-Origin-Opener-Policy": "same-origin",
  };
}

export function isProgrammaticShardToken(request: Request) {
  const productionControl = /^Bearer pb_prod_[a-f0-9]{64}$/.test(request.headers.get('authorization')??'')
    && /^\/api\/clusters\/[a-f0-9-]{36}\/(settings|lifecycle)$/.test(new URL(request.url).pathname);
  return (productionControl || /^(?:\/api\/clusters\/[a-f0-9-]{36}\/(?:sharding|gateway|replication)(?:\/|$)|\/api\/gateway\/pb-[a-f0-9]{32}(?:\/|$))/.test(new URL(request.url).pathname))
    && /^Bearer pb_(dev|prod|pat)_/.test(request.headers.get('authorization')??'')
    && !request.headers.get('cookie') && !request.headers.get('origin') && !request.headers.get('sec-fetch-site');
}

export function isCrossOriginWrite(request: Request) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return false;
  if (isProgrammaticShardToken(request)) return false;
  if (request.headers.get("sec-fetch-site") === "cross-site") return true;
  const origin = request.headers.get("origin");
  const expected = process.env.PUBLIC_ORIGIN || new URL(request.url).origin;
  return !origin || origin !== expected;
}
