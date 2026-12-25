type AuthResponse = {
  error?: string; redirect?: string; url?: string; retryAfter?: number;
  mfaRequired?: boolean; emailEnabled?: boolean; emailSent?: boolean;
  authenticatorEnabled?: boolean; passkeyEnabled?: boolean; recoveryEnabled?: boolean;
};

function responseMessage(status: number, fallback: string) {
  if (status === 403) return 'Your sign-in request was blocked. Refresh this page and try again.';
  if (status === 421) return 'This address is not configured for sign-in. Open Pollybase using its usual website address.';
  if (status === 429) return 'Too many attempts. Wait a little before trying again.';
  if (status >= 500) return 'Sign-in is temporarily unavailable. Please try again shortly.';
  return fallback;
}

// A proxy, host check, or upstream outage may return text/HTML instead of JSON.
// Never show parser errors or reflect the upstream response body into the form.
export async function readAuthResponse(response: Response, fallback: string): Promise<AuthResponse> {
  const body: unknown = await response.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error(responseMessage(response.status, fallback));
  const data = body as Record<string,unknown>, result: AuthResponse = {};
  for (const field of ['error','redirect','url'] as const) if (typeof data[field] === 'string') result[field] = data[field];
  for (const field of ['mfaRequired','emailEnabled','emailSent','authenticatorEnabled','passkeyEnabled','recoveryEnabled'] as const) if (typeof data[field] === 'boolean') result[field] = data[field];
  if (typeof data.retryAfter === 'number' && Number.isFinite(data.retryAfter) && data.retryAfter > 0) result.retryAfter = data.retryAfter;
  if (!response.ok && (!result.error || result.error === 'Forbidden')) result.error = responseMessage(response.status, fallback);
  return result;
}
