import { cookies } from "next/headers";
import { emailError, emailRequest } from "@/lib/auth/email-api";
import { revokeSession, sessionCookie, sessionCookieOptions } from "@/lib/auth/sessions";

export async function POST(request: Request) {
  try {
    await emailRequest(request);
    const store = await cookies();
    await revokeSession(store.get(sessionCookie)?.value);
    store.set(sessionCookie, "", { ...sessionCookieOptions, maxAge: 0 });
    return Response.json({ signedOut: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return emailError(error); }
}
