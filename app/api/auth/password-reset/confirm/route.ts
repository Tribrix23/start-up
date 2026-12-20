import { cookies } from "next/headers";
import { emailRequest, emailError } from "@/lib/auth/email-api";
import { VerificationError } from "@/lib/auth/errors";
import { completePasswordReset, resetCookie, resetCookieOptions } from "@/lib/auth/password-reset";
import { sessionCookie, sessionCookieOptions } from "@/lib/auth/sessions";

export async function POST(request: Request) {
  try {
    const body = await emailRequest(request);
    const store = await cookies();
    const token = store.get(resetCookie)?.value;
    if (!token) throw new VerificationError("Request a new password reset code first.");
    if (typeof body.password !== "string" || body.password !== body.confirmation) throw new VerificationError("Passwords do not match.");
    await completePasswordReset(token, typeof body.code === "string" ? body.code : "", body.password);
    store.set(resetCookie, "", { ...resetCookieOptions, maxAge: 0 });
    store.set(sessionCookie, "", { ...sessionCookieOptions, maxAge: 0 });
    return Response.json({ reset: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return emailError(error); }
}
