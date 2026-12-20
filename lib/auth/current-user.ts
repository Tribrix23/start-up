import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { findSession, sessionCookie } from "./sessions.ts";

export const currentUser = cache(async () => findSession((await cookies()).get(sessionCookie)?.value));
