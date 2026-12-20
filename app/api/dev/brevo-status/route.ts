import { checkBrevoConfiguration, EmailDeliveryError } from "@/lib/email/brevo";

export async function GET() {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  try {
    return Response.json(await checkBrevoConfiguration(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ error: error instanceof EmailDeliveryError ? error.message : "Unable to check Brevo configuration.", emailSent: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
