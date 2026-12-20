type VerificationEmailOptions = {
  purpose?: "signup" | "password-reset" | "mfa";
  firstName: string;
  email: string;
  code: string;
  expiresInMinutes?: number;
  /** A server-generated verification URL. Omit until link verification is implemented. */
  verificationUrl?: string;
  termsUrl?: string;
  privacyUrl?: string;
};

const siteUrl = "https://pollybase.vercel.app";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

function httpsUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("Email links must use HTTPS without embedded credentials.");
  return url.href;
}

/** Renders content only; the authentication service must issue, expire, and verify codes. */
export function createVerificationEmail({ firstName, email, code, expiresInMinutes = 10, verificationUrl, termsUrl, privacyUrl, purpose = "signup" }: VerificationEmailOptions) {
  if (!/^\d{6}$/.test(code)) throw new Error("Verification code must contain exactly six digits.");
  if (!Number.isSafeInteger(expiresInMinutes) || expiresInMinutes < 1) throw new Error("Code expiry must be a positive number of minutes.");
  const name = firstName.trim() || "there";
  const verifyLink = verificationUrl ? httpsUrl(verificationUrl) : undefined;
  const legalLinks = [termsUrl ? { label: "Terms", url: httpsUrl(termsUrl) } : null, privacyUrl ? { label: "Privacy", url: httpsUrl(privacyUrl) } : null].filter(item => item !== null);
  const expiry = `${expiresInMinutes} ${expiresInMinutes === 1 ? "minute" : "minutes"}`;
  const formattedCode = `${code.slice(0, 3)} ${code.slice(3)}`;
  const resetting = purpose === "password-reset";
  const signingIn = purpose === "mfa";
  const subject = signingIn ? "Your Pollybase security code" : resetting ? "Reset your Pollybase password" : "Confirm your Pollybase email address";
  const title = signingIn ? "Verify your identity" : resetting ? "Reset your password" : "Confirm your email address";
  const introduction = signingIn ? `Hi ${escapeHtml(name)}, enter this code in Pollybase to verify your identity. Never share it with anyone.` : resetting ? `Hi ${escapeHtml(name)}, enter the reset code below to choose a new password for <strong style="color:#111827;">${escapeHtml(email)}</strong>.` : `Hi ${escapeHtml(name)}, thanks for signing up for Pollybase. Enter the verification code below to confirm <strong style="color:#111827;font-weight:500;word-break:break-word;">${escapeHtml(email)}</strong> and start building your control plane.`;
  const text = [
    `Hi ${name},`,
    signingIn ? `Use this security code to verify your identity in Pollybase:` : resetting ? `Use this code to reset your Pollybase password for ${email}:` : `Thanks for signing up for Pollybase. Confirm ${email} with this verification code:`,
    code,
    `This code expires in ${expiry}.`,
    verifyLink ? `Or verify your email address: ${verifyLink}` : "",
    resetting ? "If you did not request a password reset, ignore this email. Your password has not changed. Never share this code." : "If you didn’t create a Pollybase account, you can safely ignore this email. Never share this code with anyone.",
    `Pollybase · Infrastructure Control Plane\nDocs: ${siteUrl}/docs`,
    ...legalLinks.map(link => `${link.label}: ${link.url}`),
  ].filter(Boolean).join("\n\n");
  const html = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light" />
  <meta name="supported-color-schemes" content="light" />
  <title>${subject}</title>
  <!--[if mso]><style>table { border-collapse: collapse; } body, td, a { font-family: Arial, sans-serif !important; }</style><![endif]-->
  <style>@media only screen and (max-width: 480px) { .email-padding { padding-left: 20px !important; padding-right: 20px !important; } .header-label { font-size: 10px !important; } .email-title { font-size: 22px !important; line-height: 30px !important; } }</style>
</head>
<body style="margin:0;padding:0;width:100%;background-color:#F8FAFC;color:#111827;font-family:Inter,Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
  <div style="display:none;font-size:1px;line-height:1px;color:#F8FAFC;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${title}. Your code expires in ${expiry}.</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F8FAFC;">
    <tr><td align="center" style="padding:24px 12px;">
      <!--[if mso]><table role="presentation" width="600" align="center"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;">
        <tr><td class="email-padding" style="padding:24px 32px;border-bottom:1px solid #E2E8F0;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
            <td><a href="${siteUrl}" style="text-decoration:none;"><img src="${siteUrl}/pollybase-wordmark.png" width="120" height="34" alt="Pollybase" style="display:block;width:120px;height:34px;border:0;outline:none;text-decoration:none;color:#111827;font-size:18px;font-weight:600;" /></a></td>
            <td align="right" class="header-label" style="padding-left:12px;color:#64748B;font-size:12px;line-height:16px;">${signingIn ? "Security verification" : resetting ? "Password reset" : "Account verification"}</td>
          </tr></table>
        </td></tr>
        <tr><td class="email-padding" style="padding:32px;">
          <h1 class="email-title" style="margin:0 0 8px;font-size:24px;line-height:32px;letter-spacing:-0.4px;font-weight:600;color:#111827;">${title}</h1>
          <p style="margin:0 0 24px;font-size:14px;line-height:22px;color:#64748B;">${introduction}</p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #E2E8F0;border-radius:8px;background-color:#F8FAFC;">
            <tr><td align="center" style="padding:32px 16px;">
              <p style="margin:0 0 12px;color:#64748B;font-size:12px;line-height:16px;letter-spacing:1.2px;text-transform:uppercase;">${signingIn ? "Your security code" : resetting ? "Your reset code" : "Your verification code"}</p>
              <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td align="center" style="padding:8px 20px;border:1px solid #E2E8F0;border-radius:8px;background-color:#FFFFFF;"><span style="display:inline-block;font-family:'Courier New',Courier,monospace;font-size:36px;line-height:44px;letter-spacing:5px;font-weight:600;color:#111827;white-space:nowrap;user-select:all;">${formattedCode}</span></td></tr></table>
              <p style="margin:12px 0 0;font-size:13px;line-height:18px;color:#64748B;">This code expires in ${expiry}.</p>
            </td></tr>
          </table>
          ${verifyLink ? `<p style="margin:24px 0 12px;font-size:13px;line-height:20px;color:#64748B;">Or confirm your account directly using the button below:</p>
          <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td align="center" bgcolor="#4F46E5" style="border-radius:8px;mso-padding-alt:12px 24px;"><a href="${escapeHtml(verifyLink)}" style="display:inline-block;padding:12px 24px;border:1px solid #4F46E5;border-radius:8px;background-color:#4F46E5;color:#FFFFFF;font-size:13px;line-height:18px;font-weight:500;text-decoration:none;">Verify email address</a></td></tr></table>` : ""}
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:24px;"><tr><td style="padding-top:16px;border-top:1px solid #E2E8F0;">
            <p style="margin:0;color:#64748B;font-size:13px;line-height:20px;">${resetting ? "If you did not request a password reset, ignore this email. Your password has not changed. Never share this code with anyone." : "If you didn’t request this code or create a Pollybase account, you can safely ignore this email. Never share this code with anyone."}</p>
          </td></tr></table>
        </td></tr>
        <tr><td class="email-padding" style="padding:16px 32px;background-color:#F8FAFC;border-top:1px solid #E2E8F0;border-radius:0 0 12px 12px;">
          <p style="margin:0 0 8px;font-size:12px;line-height:18px;color:#64748B;">Pollybase · Infrastructure Control Plane</p>
          <p style="margin:0;font-size:12px;line-height:18px;"><a href="${siteUrl}/docs" style="color:#64748B;text-decoration:underline;">Docs</a>${legalLinks.map(link => ` &nbsp;·&nbsp; <a href="${escapeHtml(link.url)}" style="color:#64748B;text-decoration:underline;">${link.label}</a>`).join("")}</p>
        </td></tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td></tr>
  </table>
</body>
</html>`;
  return { subject, html, text };
}
