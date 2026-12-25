import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { findSession } from "./sessions.ts";

import {sessionTokenFromHeader} from "./session-policy";

export const currentUser = cache(async () => findSession(sessionTokenFromHeader((await headers()).get("cookie"))));
