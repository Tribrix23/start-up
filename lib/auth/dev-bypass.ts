import "server-only";
import type { AuthenticatedUser } from "./sessions";

export const DEV_BYPASS_USER_ID = "dev-user";

export const DEV_BYPASS_USER: AuthenticatedUser = {
  id: DEV_BYPASS_USER_ID,
  email: "david@pollybase.local",
  firstName: "David",
  lastName: "Developer",
  goalAnswered: true,
  sourceAnswered: true,
  planSelected: true,
};

/**
 * Strictly local development auth bypass for UI/mobile design work.
 * Double-gated: requires NODE_ENV === "development" AND DEV_BYPASS_AUTH === "true".
 * Never activates in production builds or `next start`.
 */
export function isDevAuthBypassEnabled(): boolean {
  return process.env.NODE_ENV === "development" && process.env.DEV_BYPASS_AUTH === "true";
}
