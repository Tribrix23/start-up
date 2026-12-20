"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, CheckCircle, Circle, DotsThree, Gauge, GithubLogo, Globe, HardDrives, Microphone, Network, RocketLaunch, ShieldCheck, Users, YoutubeLogo, BookOpen, XLogo, MagnifyingGlass } from "@phosphor-icons/react";
import Brand from "@/components/brand/polybase-brand";
import { useSiteActions } from "@/components/site/site-shell";
import { onboardingGoals, onboardingSources } from "@/lib/auth/onboarding-options";
import styles from "./onboarding-survey.module.css";

const icons = { growth: ArrowUpRight, network: Network, shield: ShieldCheck, migrate: Globe, speed: Gauge, backup: HardDrives, rocket: RocketLaunch, other: DotsThree, search: MagnifyingGlass, github: GithubLogo, social: XLogo, video: YoutubeLogo, people: Users, book: BookOpen, audio: Microphone };

export default function OnboardingSurvey({ email, initialStep }: { email: string; initialStep: "goal" | "source" }) {
  const router = useRouter();
  const { open } = useSiteActions();
  const [step, setStep] = useState(initialStep);
  const [choice, setChoice] = useState("");
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState("");
  const destination = useRef("");
  const heading = useRef<HTMLHeadingElement>(null);
  const options = step === "goal" ? onboardingGoals : onboardingSources;
  const title = step === "goal" ? "What brings you to Pollybase?" : "Where did you hear about us?";

  async function save(skipped: boolean) {
    if (busy || leaving) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/onboarding", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ step, choice, detail, skipped }) });
      const result = await response.json();
      if (response.status === 401) { router.replace("/authenticate/login"); return; }
      if (!response.ok) throw new Error(result.error || "Could not save your answer.");
      destination.current = result.redirect;
      setLeaving(true);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Could not save your answer. Please try again."); }
    finally { setBusy(false); }
  }

  function finishTransition() {
    if (!leaving) return;
    if (step === "goal") {
      setStep("source"); setChoice(""); setDetail(""); setLeaving(false);
      window.requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
    } else { router.replace(destination.current); router.refresh(); }
  }

  return <div className={styles.page}>
    <header className={styles.header}><Brand /></header>
    <main className={styles.main}>
      <section className={`${styles.panel} ${leaving ? styles.leaving : ""}`} onAnimationEnd={event => { if (event.target === event.currentTarget) finishTransition(); }} aria-labelledby="onboarding-heading" aria-busy={busy}>
        <div className={styles.progress} aria-label={`Step ${step === "goal" ? 1 : 2} of 2`}><span data-complete /><span data-complete={step === "source" || undefined} /></div>
        <div className={styles.heading}><span className={styles.eyebrow}>Onboarding · {step === "goal" ? "Your goal" : "Quick question"}</span>
          <h1 ref={heading} tabIndex={-1} id="onboarding-heading">{title}</h1>
          <p>{step === "goal" ? "Tell us what prompted your search so we can tailor your initial workspace setup." : "A quick question to help us understand how you found Pollybase."}</p>
        </div>
        <form onSubmit={event => { event.preventDefault(); void save(false); }}>
          <fieldset disabled={busy || leaving} className={styles.options}><legend>{title}</legend>
            {options.map(option => { const Icon = icons[option.icon]; const brandSource = step === "source" ? ({ search: "/sources/google.svg", github: "/sources/github.svg", social: "/sources/x.svg", youtube: "/sources/youtube.svg" } as Record<string, string>)[option.value] : undefined; return <label key={`${step}-${option.value}`} className={styles.option} data-selected={choice === option.value} data-source={step === "source" ? option.value : undefined}>
              <input type="radio" name="onboarding-choice" value={option.value} checked={choice === option.value} onChange={() => { setChoice(option.value); setError(""); }} />
              {brandSource ? <Image src={brandSource} alt="" width={20} height={20} className={styles.brandIcon} /> : <Icon className={styles.leadingIcon} weight={step === "source" ? "duotone" : "regular"} size={18} aria-hidden="true" />}<span>{option.label}</span>{choice === option.value ? <CheckCircle size={18} weight="fill" aria-hidden="true" /> : <Circle size={18} aria-hidden="true" />}
            </label>; })}
          </fieldset>
          {choice === "other" && <div className={styles.detail}><label htmlFor="onboarding-detail">{step === "goal" ? "What are you looking to solve?" : "Where did you find Pollybase?"} <span>(optional)</span></label><input id="onboarding-detail" value={detail} onChange={event => setDetail(event.target.value)} maxLength={500} disabled={busy || leaving} placeholder={step === "goal" ? "e.g. Cost optimization or replacing manual scripts" : "e.g. Hacker News, Discord community, conference talk"} /></div>}
          {error && <p className={styles.error} role="alert">{error}</p>}
          <div className={styles.actions}><button type="button" className="button" disabled={busy || leaving} onClick={() => void save(true)}>Skip</button><button type="submit" className="button button-primary" disabled={!choice || busy || leaving}>{busy ? "Saving…" : "Continue"}<ArrowRight size={16} /></button></div>
        </form>
      </section>
    </main>
    <footer className={styles.footer}><span>Signed in as {email}</span><div><button type="button" onClick={() => open("terms")}>Terms</button><button type="button" onClick={() => open("privacy")}>Privacy</button></div></footer>
  </div>;
}
