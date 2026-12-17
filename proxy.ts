import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isCrossOriginWrite, securityHeaders } from "@/lib/security/headers";

export function proxy(request: NextRequest) {
  const nonce = randomBytes(24).toString("base64");
  const headers = securityHeaders(nonce, process.env.NODE_ENV === "development");
  const forwarded = new Headers(request.headers);
  // Replace untrusted incoming values with this request's generated policy.
  forwarded.set("x-nonce", nonce);
  forwarded.set("Content-Security-Policy", headers["Content-Security-Policy"]);

  const response = isCrossOriginWrite(request)
    ? new NextResponse("Forbidden", { status: 403 })
    : NextResponse.next({ request: { headers: forwarded } });

  for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
  response.headers.set("Cache-Control", "private, no-store");
  if (request.nextUrl.protocol === "https:") {
    response.headers.set("Strict-Transport-Security", "max-age=31536000");
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png|providers/|.*\\.(?:png|jpe?g|svg|woff2)$).*)"],
};
