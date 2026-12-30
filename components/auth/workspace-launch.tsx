"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import SmokeRevealText from "@/components/brand/smoke-reveal-text";
import { subscribeTheme, readThemeSnapshot, getServerThemeSnapshot } from "@/lib/dashboard/theme";
import styles from "./workspace-launch.module.css";

export function SignOutScreen({ ready }: { ready: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [revealed, setRevealed] = useState(false);

  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  useEffect(() => {
    // A disabled or interrupted CSS animation must never block a successful logout.
    if (revealed) return;
    const fallback = window.setTimeout(() => setRevealed(true), 2200);
    return () => window.clearTimeout(fallback);
  }, [revealed]);

  useEffect(() => {
    if (ready && revealed) window.location.replace("/authenticate/login");
  }, [ready, revealed]);

  return (
    <dialog ref={dialog} aria-label="Signing out of Pollybase" onCancel={event => event.preventDefault()}
      className="fixed inset-0 m-0 block h-dvh max-h-none w-full max-w-none border-0 bg-transparent p-0 backdrop:bg-transparent">
      <WorkspaceLaunch onSignOutReveal={() => setRevealed(true)} />
    </dialog>
  );
}

export default function WorkspaceLaunch({ ready=false,onComplete,onRetry,onSignOutReveal }: {
  ready?: boolean;
  onComplete?: () => void;
  onRetry?: () => void;
  onSignOutReveal?: () => void;
}) {
  const [showRetry,setShowRetry]=useState(false);
  const reconnecting=!!onRetry;
  useEffect(()=>{
    if(!reconnecting)return;
    const timer=window.setTimeout(()=>setShowRetry(true),6000);
    return ()=>window.clearTimeout(timer);
  },[reconnecting]);
  const [exiting, setExiting] = useState(false);
  const navigated = useRef(false);
  const [revealed, setRevealed] = useState(false);
  const [logoReady, setLogoReady] = useState(false);
  const [showName, setShowName] = useState(false);
  const symbolFrame = useRef<HTMLDivElement>(null);
  const wordmark = useRef<HTMLSpanElement>(null);
  const theme = useSyncExternalStore(subscribeTheme, readThemeSnapshot, getServerThemeSnapshot);
  const hasRevealed = useRef(false);

  useLayoutEffect(() => { document.documentElement.dataset.dashboardTheme = readThemeSnapshot().split(":")[1]; }, [theme]);
  useLayoutEffect(() => {
    if (symbolFrame.current && wordmark.current) symbolFrame.current.style.setProperty("--start-offset", `${(wordmark.current.getBoundingClientRect().width + 12) / 2}px`);
  }, []);
  useEffect(() => {
    if (!logoReady) return;
    const timer = window.setTimeout(() => setShowName(true), 350);
    return () => window.clearTimeout(timer);
  }, [logoReady]);
  useEffect(()=>{const timer=window.setTimeout(()=>setLogoReady(true),350);return()=>window.clearTimeout(timer);},[]);
  useEffect(() => {
    if (!revealed || !ready) return;
    const timer = window.setTimeout(() => setExiting(true), 1500);
    return () => window.clearTimeout(timer);
  }, [revealed, ready]);

  useEffect(() => {
    if (!exiting) return;
    const timer = window.setTimeout(() => {
      if (navigated.current) return;
      navigated.current = true;
      onComplete?.();
    }, 280);
    return () => window.clearTimeout(timer);
  }, [exiting,onComplete]);

  function revealComplete() { if (!hasRevealed.current) { hasRevealed.current = true; setRevealed(true); onSignOutReveal?.(); } }

  return <main className={`${styles.screen} ${exiting ? styles.exiting : ""}`} aria-label={onSignOutReveal ? "Signing out of Pollybase" : reconnecting ? "Reconnecting to Pollybase" : "Opening your Pollybase workspace"} aria-busy={!reconnecting}>
    <div className={styles.brand} role="status" data-revealing={showName}>
      <div ref={symbolFrame} className={styles.symbolFrame}><Image src="/pollybase-symbol-transparent.png" alt="" width={92} height={92} sizes="(max-width: 450px) 78px, 92px" className={styles.symbol} preload onLoad={() => setLogoReady(true)} onError={() => setLogoReady(true)} /></div>
      <span ref={wordmark} className={styles.wordmark}>
        {!showName ? <span aria-hidden="true" style={{ opacity: 0 }}>Pollybase</span>
          : revealed ? "Pollybase" : <SmokeRevealText text="Pollybase" onReveal={revealComplete} />}
      </span>
      {!reconnecting&&<span className={styles.srOnly}>{onSignOutReveal ? "Signing out…" : "Opening your workspace…"}</span>}
    </div>
    {onRetry&&<div className={styles.recovery}>
      <p role="status">Reconnecting to your workspace…</p>
      {showRetry&&<button type="button" onClick={onRetry}>Retry now</button>}
    </div>}
  </main>;
}
