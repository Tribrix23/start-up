import { createVerificationEmail } from "@/lib/email/verification";

export function GET() {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });

  const { html } = createVerificationEmail({
    firstName: "Alex",
    email: "alex.morgan@company.dev",
    code: "482917",
  });

  // Keep the development preview within the app's same-origin image policy.
  // Delivered emails retain the absolute, publicly hosted wordmark URL.
  const preview = html.replace('src="https://pollybase.vercel.app/pollybase-wordmark.png"', 'src="/pollybase-wordmark.png"').replace('href="https://pollybase.vercel.app/authenticate/copy-code#', 'href="/authenticate/copy-code#');

  return new Response(preview, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    },
  });
}
