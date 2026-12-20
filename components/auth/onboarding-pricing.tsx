"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Brand from "@/components/brand/polybase-brand";
import PricingPage from "@/components/pricing/pricing-page";
import { useSiteActions } from "@/components/site/site-shell";
import type { Billing } from "@/lib/pricing/plans";
import styles from "./onboarding-pricing.module.css";

export default function OnboardingPricing({ email }: { email: string }) {
  const router = useRouter();
  const { open } = useSiteActions();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function startFree(billing: Billing) {
    if (pending) return;
    setPending(true); setError("");
    try {
      const response = await fetch("/api/onboarding/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan: "developer", billing }) });
      const result = await response.json();
      if (response.status === 401) { router.replace("/authenticate/login"); return; }
      if (!response.ok) throw new Error(result.error || "Could not select your plan. Please try again.");
      router.replace(result.redirect, { scroll: false });
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Could not select your plan. Please try again."); setPending(false); }
  }

  return <div className={styles.page}>
    <header className={styles.header}><Brand /><span>One last step</span></header>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <PricingPage onboarding onStartFree={billing => void startFree(billing)} pending={pending} />
    <footer className={styles.footer}><span>Signed in as {email}</span><div><button onClick={() => open("terms")}>Terms</button><button onClick={() => open("privacy")}>Privacy</button></div></footer>
  </div>;
}
