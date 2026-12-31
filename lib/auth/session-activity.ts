import { dashboardLoginURL } from "./navigation.ts";

export const sessionCheckRequested = "pollybase:check-session";

export function watchSession(protectedPage: boolean) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let lastActivity = -Infinity;
  let pending: AbortController | undefined;
  let timer: number | undefined;

  function pause() {
    window.clearTimeout(timer);
    pending?.abort();
    pending = undefined;
  }

  function stop() {
    pause();
    lifetime.abort();
  }

  async function check(method: "GET" | "POST" = "GET") {
    if (signal.aborted || document.hidden || (pending && method === "GET")) return;
    pause();
    const request = new AbortController();
    pending = request;
    const timeout = window.setTimeout(() => request.abort(), 8000);
    try {
      const response = await fetch("/api/auth/activity", {
        method, signal: request.signal, cache: "no-store", credentials: "same-origin",
      });
      if (request.signal.aborted || response.status !== 401) return;
      stop();
      if (protectedPage) {
        // Leave the cached dashboard and replace its history entry on mobile.
        window.location.replace(dashboardLoginURL(window.location.pathname));
      } else {
        window.location.reload();
      }
    } catch {
      // A failed connection is not proof of revocation. Retry when visible.
    } finally {
      window.clearTimeout(timeout);
      if (pending === request) {
        pending = undefined;
        if (!document.hidden && !signal.aborted) {
          timer = window.setTimeout(refresh, protectedPage ? 10000 : 60000);
        }
      }
    }
  }

  function refresh() { void check(); }
  function activity(event: Event) {
    if (!event.isTrusted || document.hidden || Date.now() - lastActivity < 30000) return;
    lastActivity = Date.now();
    void check("POST");
  }

  for (const type of ["pointerdown", "keydown", "wheel", "touchstart"]) {
    document.addEventListener(type, activity, { passive: true, signal });
  }
  document.addEventListener("visibilitychange", () => document.hidden ? pause() : refresh(), { signal });
  window.addEventListener("pagehide", pause, { signal });
  for (const type of ["pageshow", "focus", "online", sessionCheckRequested]) {
    window.addEventListener(type, refresh, { signal });
  }
  refresh();
  return stop;
}
