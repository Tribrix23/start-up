import {dashboardReturnTo} from "@/lib/auth/navigation";
import {emailFactorEnabled,issueEmailFactor,emailFactorCookie,emailFactorOptions} from "@/lib/auth/email-factor";
import {configuredFactors,factorRequired,challenge,securityCookie,securityCookieOptions} from "@/lib/auth/mfa";
import {recordBrowserLogin} from "@/lib/auth/browser-login";
import { cookies } from "next/headers";
import { emailRequest, emailError } from "@/lib/auth/email-api";
import { VerificationError } from "@/lib/auth/errors";
import { findSession, loginWithPassword, sessionCookie, sessionCookieOptions, userDestination, revokeSession, tokenHash } from "@/lib/auth/sessions";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const body = await emailRequest(request);
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!email || email.length > 254 || !password || password.length > 256) throw new VerificationError("Enter your email and password.");
    const session = await loginWithPassword(email, password);

    const user = await findSession(session.token);
    if (!user) throw new Error("Session creation failed.");
    if(await factorRequired(user.id)){await revokeSession(session.token);const pending=await challenge(user.id,'login');(await cookies()).set(securityCookie,pending,securityCookieOptions);let emailSent=false;if(await emailFactorEnabled(user.id)){try{const value=await issueEmailFactor(user.id,tokenHash(pending),'login');(await cookies()).set(emailFactorCookie,value,emailFactorOptions);emailSent=true;}catch{/* Other enrolled factors remain usable; explicit resend returns delivery errors. */}}return Response.json({mfaRequired:true,emailSent,...await configuredFactors(user.id)},{headers:{'Cache-Control':'no-store'}});}
    const oldToken=(await cookies()).get(sessionCookie)?.value;
    await revokeSession(oldToken);
    await recordBrowserLogin(request,session.token);
    (await cookies()).set(sessionCookie, session.token, { ...sessionCookieOptions, expires: session.expiresAt });
    const destination = userDestination(user);
    return Response.json({ redirect: dashboardReturnTo(body.returnTo)??(destination.startsWith("/dashboard/") ? "/onboarding/launch" : destination) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return emailError(error); }
}
