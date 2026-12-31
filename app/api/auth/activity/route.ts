import { sessionTokenFromHeader } from "@/lib/auth/session-policy";
import { findSession, recordActivity } from "@/lib/auth/sessions";
import { isCrossOriginWrite } from "@/lib/security/headers";

function status(active: boolean) {
  return new Response(null, { status: active ? 204 : 401, headers: { "Cache-Control": "no-store" } });
}

// A status poll can lock an idle tab, but must never extend its session.
export async function GET(request: Request) {
  return status(!!await findSession(sessionTokenFromHeader(request.headers.get("cookie"))));
}

export async function POST(request: Request) {
  if (isCrossOriginWrite(request)) return new Response(null, { status: 403 });
  return status(await recordActivity(sessionTokenFromHeader(request.headers.get("cookie"))));
}
