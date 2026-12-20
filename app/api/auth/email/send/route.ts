import { cookies } from "next/headers";
import { emailError, emailRequest } from "@/lib/auth/email-api";
import { issueVerification, VerificationError, verificationCookie, verificationCookieOptions } from "@/lib/auth/email-verification";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await emailRequest(request);
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const firstName = typeof body.firstName === "string" ? body.firstName.trim() : "";
    if (!email || email.length > 254 || !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(email) || !firstName || firstName.length > 100 || /[\r\n\0]/.test(firstName)) throw new VerificationError("Enter your first name and a valid email address.");
    const store = await cookies();
    const registration = typeof body.password === "string" && typeof body.lastName === "string" ? { password: body.password, lastName: body.lastName } : undefined;
    const token = await issueVerification(firstName, email, registration, store.get(verificationCookie)?.value);
    store.set(verificationCookie, token, verificationCookieOptions);
    return Response.json({ sent: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return emailError(error); }
}
