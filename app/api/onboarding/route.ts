import { currentUser } from "@/lib/auth/current-user";
import { emailRequest, emailError } from "@/lib/auth/email-api";
import { VerificationError } from "@/lib/auth/errors";
import { saveOnboardingAnswer } from "@/lib/auth/onboarding";

export async function POST(request: Request) {
  try {
    const body = await emailRequest(request);
    const user = await currentUser();
    if (!user) throw new VerificationError("Sign in to continue.", 401);
    const redirect = await saveOnboardingAnswer(user.id, body);
    return Response.json({ saved: true, redirect }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return emailError(error); }
}
