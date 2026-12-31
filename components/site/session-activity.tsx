"use client";

import { useEffect } from "react";

export default function SessionActivity() {
  useEffect(() => {
    let lastActivity = 0;
    const controller = new AbortController();
    const { signal } = controller;
    async function check(method: "GET" | "POST") {
      try {
        const response = await fetch("/api/auth/activity", { signal, method, cache: "no-store" });
        if (response.status === 401 && !signal.aborted) window.location.reload();
      } catch {
        // Offline requests never extend server-side expiry.
      }
    }
    function activity(event: Event) {
      if (!event.isTrusted || document.hidden || Date.now() - lastActivity < 30000) return;
      lastActivity = Date.now();
      void check("POST");
    }
    for (const type of ["pointerdown", "keydown", "wheel", "touchstart"]) {
      document.addEventListener(type, activity, { passive: true, signal });
    }
    function checkVisible() {
      if (!document.hidden) void check("GET");
    }
    document.addEventListener("visibilitychange", checkVisible, { signal });
    window.addEventListener("pageshow", checkVisible, { signal });
    const timer = window.setInterval(checkVisible, 60000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, []);
  return null;
}
