import {recordBrowserLogin} from "@/lib/auth/browser-login";
import { cookies } from "next/headers";
import { emailError, emailRequest } from "@/lib/auth/email-api";
import { confirmVerification, VerificationError, verificationCookie, verificationCookieOptions } from "@/lib/auth/email-verification";
import { sessionCookie, sessionCookieOptions } from "@/lib/auth/sessions";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await emailRequest(request);
    const store = await cookies();
    const token = store.get(verificationCookie)?.value;
    if (!token) throw new VerificationError("Request a new verification code first.");
    const session = await confirmVerification(token, typeof body.code === "string" ? body.code : "");
    await recordBrowserLogin(request,session.token);
    store.set(sessionCookie, session.token, { ...sessionCookieOptions, expires: session.expiresAt });
    store.set(verificationCookie, "", { ...verificationCookieOptions, maxAge: 0 });
    return Response.json({ verified: true, redirect: "/onboarding" }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return emailError(error); }
}
