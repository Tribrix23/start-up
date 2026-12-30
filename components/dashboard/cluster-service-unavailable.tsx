"use client";

import {useRouter} from "next/navigation";
import {useEffect, useTransition} from "react";
import styles from "./cluster-service-unavailable.module.css";

export default function ClusterServiceUnavailable() {
  const router=useRouter();
  const [pending,startTransition]=useTransition();
  useEffect(() => {
    if (pending) return;
    const controller = new AbortController();
    let timer: number;
    async function probe() {
      if (document.hidden || controller.signal.aborted) return;
      try {
        const response = await fetch("/api/clusters", {
          cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)])
        });
        if (response.ok && Array.isArray((await response.json()).clusters) && !controller.signal.aborted) {
          startTransition(() => router.refresh());
          return;
        }
      } catch { /* Wait for the next check. */ }
      if (!controller.signal.aborted) timer = window.setTimeout(probe, 15000);
    }
    const resume = () => { window.clearTimeout(timer); timer = window.setTimeout(probe, 300); };
    timer = window.setTimeout(probe, 5000);
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [pending, router]);
  return <main className={styles.main}>
    <section role="alert" className={styles.card}>
      <h1>Cluster service temporarily unavailable</h1>
      <p>Your clusters could not be loaded. We’ll reconnect automatically.</p>
      <button type="button" disabled={pending} onClick={()=>startTransition(()=>router.refresh())}>
        {pending?"Reconnecting…":"Retry connection"}
      </button>
    </section>
  </main>;
}
