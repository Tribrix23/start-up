import "server-only";
import { createVerificationEmail } from "./verification.ts";

export class EmailDeliveryError extends Error {
  rejected: boolean;
  constructor(message: string, rejected = false) { super(message); this.rejected = rejected; }
}

async function brevo(path: string, body?: unknown) {
  const key = process.env.BREVO_API_KEY;
  if (!key) throw new EmailDeliveryError("Email sending is not configured.", true);
  let response: Response;
  try {
    response = await fetch(`https://api.brevo.com/v3/${path}`, {
      method: body ? "POST" : "GET",
      headers: { "api-key": key, accept: "application/json", "content-type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new EmailDeliveryError("Email delivery is temporarily unavailable. Please try again later.");
  }
  if (!response.ok) {
    // Classify known errors without exposing raw provider details, addresses, or keys.
    const detail = await response.text();
    let message = "Brevo could not accept the email. Please try again later.";
    if (/unrecogni[sz]ed ip|unauthori[sz]ed ip|ip address.*(block|authori[sz])/i.test(detail)) message = "Brevo blocked this server's IP address. Review the request in Brevo Security > Authorized IPs and authorize this server if you recognize it.";
    else if (response.status === 401) message = "Brevo rejected BREVO_API_KEY. Use an active Brevo API key (not an SMTP key), then restart the server.";
    else if (response.status === 403) message = "Brevo denied this API operation. Check the key's permissions and your account's transactional-email authorization.";
    else if (/sender/i.test(detail)) message = "Brevo rejected the sender. Configure BREVO_SENDER_EMAIL with a verified sender address in your Brevo account.";
    throw new EmailDeliveryError(message, response.status < 500);
  }
  return response.json();
}

export async function checkBrevoConfiguration() {
  // Read-only provider request. Do not return sender identities or account details.
  const data = await brevo("senders") as { senders?: { email: string; active: boolean }[] };
  const active = data.senders?.filter(sender => sender.active) ?? [];
  const configured = process.env.BREVO_SENDER_EMAIL;
  if (configured && !active.some(sender => sender.email.toLowerCase() === configured.toLowerCase())) throw new EmailDeliveryError("BREVO_SENDER_EMAIL does not match an active verified Brevo sender.", true);
  if (!configured && active.length !== 1) throw new EmailDeliveryError("Set BREVO_SENDER_EMAIL to one of your verified Brevo sender addresses.", true);
  return { authentication: "accepted", sender: "available", emailSent: false };
}

async function verifiedSender() {
  let senderEmail = process.env.BREVO_SENDER_EMAIL;
  if (!senderEmail) {
    const data = await brevo("senders") as { senders?: { email: string; active: boolean }[] };
    const active = data.senders?.filter(sender => sender.active) ?? [];
    if (active.length !== 1) throw new EmailDeliveryError("Set BREVO_SENDER_EMAIL to a verified sender address in Brevo.", true);
    senderEmail = active[0].email;
  }
  return senderEmail;
}

export async function sendDeviceAlert(email: string, browser: string, os: string, time: Date) {
  await brevo("smtp/email", {
    sender: { email: await verifiedSender(), name: "Pollybase" },
    to: [{ email }],
    subject: "New sign-in to your Pollybase account",
    textContent: `A browser we did not recognize signed in to your Pollybase account using ${browser} on ${os} at ${time.toUTCString()}.\n\nIf this was you, no action is needed. Private browsing or clearing cookies can trigger this alert. Otherwise, open Pollybase directly, sign out all devices in Account Security, change your password and review your MFA methods.`,
    tags: ["security-alert"],
  });
}

export async function sendVerificationEmail(firstName: string, email: string, code: string, purpose: "signup" | "password-reset" | "mfa" = "signup") {
  const senderEmail = await verifiedSender();
  const content = createVerificationEmail({ firstName, email, code, purpose, expiresInMinutes: purpose === "mfa" ? 5 : 10 });
  await brevo("smtp/email", {
    sender: { email: senderEmail, name: "Pollybase" },
    to: [{ email, name: firstName }],
    subject: content.subject,
    htmlContent: content.html,
    textContent: content.text,
    tags: [purpose === "mfa" ? "mfa" : purpose === "password-reset" ? "password-reset" : "email-verification"],
  });
}
