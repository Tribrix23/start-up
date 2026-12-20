import { isCrossOriginWrite } from "../security/headers.ts";
import { VerificationError } from "./errors.ts";
import { EmailDeliveryError } from "../email/brevo.ts";

export async function emailRequest(request: Request, maximumBytes = 4096) {
  if (isCrossOriginWrite(request)) throw new VerificationError("Forbidden", 403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) throw new VerificationError("Expected JSON.", 415);
  const reader = request.body?.getReader();
  if (!reader) throw new VerificationError("Request body is required.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maximumBytes) { await reader.cancel(); throw new VerificationError("Request is too large.", 413); }
      chunks.push(value);
    }
    const body: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new VerificationError("Invalid request.");
    return body as Record<string, unknown>;
  } catch (error) {
    if (error instanceof VerificationError) throw error;
    throw new VerificationError("Invalid JSON request.");
  } finally { reader.releaseLock(); }
}

export function emailError(error: unknown) {
  const status = error instanceof VerificationError ? error.status : 503;
  const message = error instanceof VerificationError || error instanceof EmailDeliveryError ? error.message : "Email verification is temporarily unavailable. Please try again later.";
  const retryAfter = error instanceof VerificationError ? error.retryAfter : error instanceof EmailDeliveryError && error.rejected ? 60 : undefined;
  return Response.json({ error: message, ...(retryAfter ? { retryAfter } : {}) }, { status, headers: { "Cache-Control": "no-store", ...(retryAfter ? { "Retry-After": String(retryAfter) } : status === 429 ? { "Retry-After": "900" } : {}) } });
}
