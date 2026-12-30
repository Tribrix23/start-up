"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import WorkspaceLaunch from "@/components/auth/workspace-launch";
import { dashboardLoginURL } from "@/lib/auth/navigation";
import { connectionCheck, reconnected } from "@/lib/dashboard/dashboard-fetch";

export default function DashboardSessionBoundary({ userId, children }: { userId: string; children: ReactNode }) {
  const pathname = usePathname();
  const [unavailable, setUnavailable] = useState(false);
  const blocker = useRef<HTMLDialogElement>(null);
  const retry = useRef<() => void>(() => {});

  useLayoutEffect(() => {
    const dialog = blocker.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [unavailable]);

  useEffect(() => {
    const controller = new AbortController();
    let pending = false, again = false, failures = 0, recovering = false;
    let timer: number | undefined;
    let cluster: string | undefined;

    function offline() {
      recovering = true;
      setUnavailable(true);
    }

    async function verify() {
      if (document.hidden || controller.signal.aborted) return;
      if (pending) { again = true; return; }
      window.clearTimeout(timer);
      pending = true;
      let delay = 60000;
      const options = { cache: "no-store" as const, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]) };
      try {
        const response = await fetch("/api/auth/session", options);
        if (controller.signal.aborted) return;
        if (response.status === 401) {
          window.location.replace(dashboardLoginURL(window.location.pathname + window.location.search));
          return;
        }
        if (response.status === 403) { window.location.replace("/access-denied"); return; }
        if (!response.ok) throw Error("Session verification unavailable.");
        const result = await response.json();
        if (controller.signal.aborted) return;
        if (!result?.user?.id) throw Error("Incomplete session response.");
        if (result.user.id !== userId) { window.location.replace("/access-denied"); return; }

        // A valid Tokyo session alone doesn't prove the cluster's regional API is back.
        if (cluster) {
          const probe = await fetch("/api/clusters/" + cluster + "/databases", options);
          void probe.body?.cancel().catch(() => {});
          if (probe.status >= 500) throw Error("Workspace unavailable.");
        }
        if (controller.signal.aborted || again) return;
        cluster = undefined;
        failures = 0;
        setUnavailable(false);
        if (recovering) window.dispatchEvent(new Event(reconnected));
        recovering = false;
      } catch {
        if (controller.signal.aborted) return;
        offline();
        delay = Math.min(30000, (750 + Math.random() * 250) * 2 ** Math.min(failures++, 6));
      } finally {
        pending = false;
        if (!controller.signal.aborted) {
          timer = window.setTimeout(verify, again ? 100 : delay);
          again = false;
        }
      }
    }

    function check(event: Event) {
      const id = (event as CustomEvent).detail;
      if (typeof id === "string" && /^[a-f0-9-]{36}$/i.test(id)) cluster = id;
      void verify();
    }
    function lostNetwork() { offline(); void verify(); }
    function restore(event: PageTransitionEvent) { if (event.persisted) void verify(); }
    retry.current = verify;
    window.addEventListener("offline", lostNetwork);
    window.addEventListener(connectionCheck, check);
    window.addEventListener("focus", verify);
    document.addEventListener("visibilitychange", verify);
    window.addEventListener("pageshow", restore);
    window.addEventListener("online", verify);
    queueMicrotask(verify);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      window.removeEventListener("offline", lostNetwork);
      window.removeEventListener(connectionCheck, check);
      window.removeEventListener("online", verify);
      window.removeEventListener("focus", verify);
      document.removeEventListener("visibilitychange", verify);
      window.removeEventListener("pageshow", restore);
    };
  }, [pathname, userId]);

  return <>{children}{unavailable && <dialog ref={blocker} aria-label="Reconnecting to Pollybase"
    onCancel={event => event.preventDefault()}
    className="fixed inset-0 m-0 block h-dvh max-h-none w-full max-w-none border-0 bg-transparent p-0 backdrop:bg-transparent">
    <WorkspaceLaunch onRetry={() => retry.current()} />
  </dialog>}</>;
}
