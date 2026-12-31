"use client";

import { useEffect } from "react";
import { watchSession } from "@/lib/auth/session-activity";

export default function SessionActivity({ protectedPage }: { protectedPage: boolean }) {
  useEffect(() => watchSession(protectedPage), [protectedPage]);
  return null;
}
