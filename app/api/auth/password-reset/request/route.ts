import { cookies } from "next/headers";
import { emailRequest, emailError } from "@/lib/auth/email-api";
import { VerificationError } from "@/lib/auth/errors";
import { issuePasswordReset, resetCookie, resetCookieOptions } from "@/lib/auth/password-reset";

export async function POST(request: Request) {
  try {
    const body = await emailRequest(request);
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!email || email.length > 254 || !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(email)) throw new VerificationError("Enter a valid email address.");
    const token = await issuePasswordReset(email);
    (await cookies()).set(resetCookie, token, resetCookieOptions);
    return Response.json({ requested: true, message: "If an account exists for this email, a reset code has been sent." }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return emailError(error); }
}
