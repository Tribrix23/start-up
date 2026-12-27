"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import SmokeRevealText from "@/components/brand/smoke-reveal-text";
import { subscribeTheme, readThemeSnapshot, getServerThemeSnapshot } from "@/lib/dashboard/theme";
import styles from "./workspace-launch.module.css";
import {acquireLoadingSound} from '@/lib/notifications/loading-sound';

export default function WorkspaceLaunch({ ready=false,onComplete,onRetry }: { ready?:boolean;onComplete?:()=>void;onRetry?:()=>void }) {
  const [showRetry,setShowRetry]=useState(false);
  const reconnecting=!!onRetry;
  useEffect(()=>{
    if(!reconnecting)return;
    const timer=window.setTimeout(()=>setShowRetry(true),6000);
    return ()=>window.clearTimeout(timer);
  },[reconnecting]);
  const [exiting, setExiting] = useState(false);
  useEffect(()=>{if(!exiting)return acquireLoadingSound();},[exiting]);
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

  function revealComplete() { if (!hasRevealed.current) { hasRevealed.current = true; setRevealed(true); } }

  return <main className={`${styles.screen} ${exiting ? styles.exiting : ""}`} aria-label={reconnecting?"Reconnecting to Pollybase":"Opening your Pollybase workspace"} aria-busy={!reconnecting}>
    <div className={styles.brand} role="status" data-revealing={showName}>
      <div ref={symbolFrame} className={styles.symbolFrame}><Image src="/pollybase-symbol-transparent.png" alt="" width={92} height={92} sizes="(max-width: 450px) 78px, 92px" className={styles.symbol} preload onLoad={() => setLogoReady(true)} onError={() => setLogoReady(true)} /></div>
      <span ref={wordmark} className={styles.wordmark}>{showName ? <SmokeRevealText text="Pollybase" onReveal={revealComplete} /> : <span aria-hidden="true" style={{ opacity: 0 }}>Pollybase</span>}</span>
      {!reconnecting&&<span className={styles.srOnly}>Opening your workspace…</span>}
    </div>
    {onRetry&&<div className={styles.recovery}>
      <p role="status">Reconnecting to your workspace…</p>
      {showRetry&&<button type="button" onClick={onRetry}>Retry now</button>}
    </div>}
  </main>;
}
