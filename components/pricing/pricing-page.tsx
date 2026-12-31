"use client";

import { ViewTransition, useState } from "react";
import CountUp from "./count-up";
import { Check } from "@phosphor-icons/react";
import { useSiteActions } from "@/components/site/site-shell";
import { computeQuote, computeRates, dollars } from "@/lib/clusters/compute-pricing";
import { business, comparison, developer, enterprise, pro, type Billing, type BusinessTier } from "@/lib/pricing/plans";
import styles from "./pricing-page.module.css";

function Price({ amount }: { amount: number }) {
  const [initial] = useState(amount);
  return (
    <strong>
      <CountUp from={initial} to={amount} prefix="$" mode="roll" easing="expo"
        trigger="load" duration={0.65} decimals={0} />
    </strong>
  );
}

export default function PricingPage({ onboarding = false, onStartFree, pending = false }: { onboarding?: boolean; onStartFree?: (billing: Billing) => void; pending?: boolean }) {
  const [billing, setBilling] = useState<Billing>("monthly");
  const [tier, setTier] = useState<BusinessTier>("basic");
  const { open } = useSiteActions();
  const example = computeQuote(pro.name, computeRates.shared_micro.id, [], billing);

  return (
    <main className={`main-container ${styles.page} ${onboarding ? styles.onboarding : ""}`}>
      <section className={styles.intro}>
        <ViewTransition name="auth-form" default="none" share={{ "site-navigation": "site-heading-morph", default: "none" }} enter={{ "site-navigation": "site-heading-morph", default: "none" }} exit={{ "site-navigation": "site-heading-morph", default: "none" }}>
        <div>
          <h1>Predictable control plane pricing</h1>
          <p>Connect your own AWS RDS, Neon, Supabase, or MongoDB Atlas instances. Every plan includes a shared gateway. Additional compute is optional. Your database provider bills you separately for storage.</p>
        </div>
        </ViewTransition>
        <div className={styles.toggle} role="group" aria-label="Billing interval">
          <button type="button" aria-pressed={billing === "monthly"} onClick={() => setBilling("monthly")}>Monthly</button>
          <button type="button" aria-pressed={billing === "annual"} onClick={() => setBilling("annual")}>Annual <span className={styles.badge}>Save ~10%</span></button>
        </div>
      </section>

      <section className={styles.plans} aria-label="Pricing plans">
        {[developer, pro, business[tier], enterprise].map((plan, index) => (
          <article className={`${styles.plan} ${index === 1 ? styles.recommended : ""}`} key={index === 2 ? "Business" : plan.name}>
            <div className={styles.planTitle}>
              <h2>{index === 2 ? "Business" : plan.name}</h2>
              {index === 1 && <span className={styles.badge}>Recommended</span>}
              {index === 2 && (
                <div className={styles.toggle} role="group" aria-label="Business plan">
                  <button type="button" aria-pressed={tier === "basic"} onClick={() => setTier("basic")}>Basic</button>
                  <button type="button" aria-pressed={tier === "pro"} onClick={() => setTier("pro")}>Pro</button>
                </div>
              )}
            </div>
            <p className={styles.description}>{plan.description}</p>
            <div className={styles.price} aria-live="polite">
              {plan.price ? <Price amount={plan.price[billing]} /> : <strong>Contact us</strong>}
              {billing === "annual" && plan.price && plan.price.monthly > plan.price.annual && (
                <s className={styles.originalPrice}>${plan.price.monthly}</s>
              )}
              {plan.price && <span>{billing === "annual" && plan.price.annual > 0 ? "/ month, billed annually" : "/ month"}</span>}
            </div>
            <button type="button" className={`button ${index === 1 ? "button-primary" : ""}`} disabled={onboarding && pending} onClick={() => onboarding ? index === 0 ? onStartFree?.(billing) : open("sales", { plan: plan.name, billing }) : plan.price ? open("start", { plan: plan.name, billing }) : open("sales")}>{onboarding && pending && index === 0 ? "Preparing your workspace…" : plan.action}</button>
            <ul>
              <li><Check size={15} aria-hidden="true" />{plan.computeCredit === null ? "Custom compute terms" : plan.computeCredit === 0 ? "Starter Edge included" : plan.name === "Pro" ? "Enhanced shared gateway included" : "Priority shared gateway included"}</li>
              {!!plan.computeCredit && <li><Check size={15} aria-hidden="true" />{"$"}{plan.computeCredit} monthly credit toward optional compute quotes</li>}
              {plan.features.map((feature) => <li key={feature}><Check size={15} aria-hidden="true" />{feature}</li>)}
            </ul>
          </article>
        ))}
      </section>

      {!onboarding && example && <p className={styles.onboardingNote}>
        With optional Shared Micro, Pro is estimated at <strong>{dollars(example.total)} per month</strong>
        {" "}({dollars(example.subscription)} subscription + {dollars(example.compute)} pooled compute − {dollars(example.credit)} account credit).
        {billing === "annual" && " The subscription is billed annually."} Compute upgrades require a confirmed quote.
      </p>}
      {onboarding ? <p id="onboarding-plan-note" className={styles.onboardingNote}>Start free with Developer, or contact us about a paid plan.</p> : <section id="compare-capabilities" aria-labelledby="comparison-title">
        <div className={styles.comparisonHeader}>
          <h2 id="comparison-title">Compare capabilities</h2>
          <span>Control-plane tiers</span>
        </div>
        <p className={styles.tableHint} id="comparison-scroll-hint">Swipe the table to compare all plans.</p>
        <div className={styles.tableScroll} role="region" aria-labelledby="comparison-title" aria-describedby="comparison-scroll-hint" tabIndex={0}>
          <table>
            <thead><tr>{["Capability", "Developer", "Pro", "Business Basic", "Business Pro", "Enterprise"].map((name) => <th key={name} scope="col">{name}</th>)}</tr></thead>
            {comparison.map(({ title, rows }) => (
              <tbody key={title}>
                <tr className={styles.category}><th scope="rowgroup" colSpan={6}>{title}</th></tr>
                {rows.map(([label, ...values]) => <tr key={label}><th scope="row">{label}</th>{values.map((value, index) => <td key={index}>{value}</td>)}</tr>)}
              </tbody>
            ))}
          </table>
        </div>
      </section>}
    </main>
  );
}
