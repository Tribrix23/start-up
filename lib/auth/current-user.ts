import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { findSession, sessionCookie } from "./sessions.ts";
import { DEV_BYPASS_USER, isDevAuthBypassEnabled } from "./dev-bypass.ts";

export const currentUser = cache(async () => {
  if (isDevAuthBypassEnabled()) return DEV_BYPASS_USER;
  return findSession((await cookies()).get(sessionCookie)?.value);
});
