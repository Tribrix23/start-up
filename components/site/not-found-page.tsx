"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { LinkBreak } from "@phosphor-icons/react";
import Brand from "@/components/brand/polybase-brand";
import { clusterPath, isValidUserId } from "@/lib/dashboard/cluster-config";
import { useSiteActions } from "./site-shell";
import styles from "./not-found-page.module.css";

export default function NotFoundPage() {
  const { open } = useSiteActions();
  const params = useParams();
  const userId = typeof params.userId === "string" && isValidUserId(params.userId) ? params.userId : "demo-user";
  const dashboard = clusterPath(userId);

  return <div className={styles.page} data-not-found-page>
    <header className={styles.header}><Brand /><Link href={dashboard}>Dashboard</Link></header>
    <main className={styles.main}>
      <div className={styles.content}>
        <div className={styles.icon}><LinkBreak size={25} aria-hidden="true" /></div>
        <div className={styles.message}>
          <span className={styles.code}>404</span>
          <h1>Page not found</h1>
          <p>Sorry, we couldn’t find the page you’re looking for. It may have been moved or removed.</p>
        </div>
        <div className={styles.actions}><Link href="/" className={styles.primary}>Back to home</Link><Link href={dashboard}>Open dashboard</Link></div>
        <nav className={styles.links} aria-label="Helpful links"><Link href="/pricing" scroll={false}>Pricing</Link><Link href="/authenticate/login">Sign in</Link><button type="button" onClick={() => open("terms")}>Terms</button></nav>
      </div>
    </main>
  </div>;
}
