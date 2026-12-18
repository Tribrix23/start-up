"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Check } from "@phosphor-icons/react";
import { useSiteActions } from "@/components/site/site-shell";
import { business, comparison, developer, enterprise, pro, type Billing, type BusinessTier } from "@/lib/pricing/plans";
import styles from "./pricing-page.module.css";

export default function PricingPage() {
  const [billing, setBilling] = useState<Billing>("monthly");
  const [tier, setTier] = useState<BusinessTier>("basic");
  const { open } = useSiteActions();
  const comparisonSection = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timer = window.setTimeout(() => {
      comparisonSection.current?.scrollIntoView({ block: "start", behavior: reduceMotion.matches ? "instant" : "smooth" });
    }, 650);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <main className={`main-container ${styles.page}`}>
      <section className={styles.intro}>
        <div>
          <h1>Predictable control plane pricing</h1>
          <p>Connect your own AWS RDS, Neon, Supabase, or MongoDB Atlas instances. Pay Pollybase for orchestration. Your database provider bills you separately for storage.</p>
        </div>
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
              <strong>{plan.price ? `$${plan.price[billing]}` : "Custom"}</strong>
              {billing === "annual" && plan.price && plan.price.monthly > plan.price.annual && (
                <s className={styles.originalPrice}>${plan.price.monthly}</s>
              )}
              {plan.price && <span>{billing === "annual" && plan.price.annual > 0 ? "/ month, billed annually" : "/ month"}</span>}
            </div>
            <button type="button" className={`button ${index === 1 ? "button-primary" : ""}`} onClick={() => plan.price ? open("start", { plan: plan.name, billing }) : open("sales")}>{plan.action}</button>
            <ul>
              {plan.features.map((feature) => <li key={feature}><Check size={15} aria-hidden="true" />{feature}</li>)}
            </ul>
          </article>
        ))}
      </section>

      <section ref={comparisonSection} id="compare-capabilities" aria-labelledby="comparison-title">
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
      </section>
    </main>
  );
}
