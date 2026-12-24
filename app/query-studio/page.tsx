import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, Code, Columns, ShieldCheck, Table } from "@/components/site/ssr-icons";
import { featureCopy } from "@/lib/landing/product-copy";
import styles from "@/components/marketing/product-page.module.css";

export const metadata: Metadata = {
  title: "Query Studio — Pollybase",
  description: "Explore connected tables, run targeted SQL with read-only safeguards, and inspect schemas across your Pollybase cluster.",
};

const queryFeature = featureCopy.query;

export default function QueryStudioPage() {
  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <div className={styles.heroInner}>
          <span className={styles.eyebrow}><Code size={14} aria-hidden="true" /> Developers · Query Studio</span>
          <h1>One workspace for inspecting and querying your connected data.</h1>
          <p>{queryFeature.detail} Designed to keep operational exploration safe with explicit target selection, policy confirmation on writes, and schema visibility.</p>
          <div className={styles.actions}>
            <Link className={styles.primary} href="/authenticate/login">Open workspace <ArrowRight size={15} aria-hidden="true" /></Link>
            <Link href="/docs#quickstart">Quickstart guide</Link>
            <Link href="/docs/guides/api">API reference</Link>
          </div>
        </div>
      </section>

      <main className={styles.container}>
        <section className={styles.section} aria-labelledby="workspace-views-heading">
          <header className={styles.sectionHeader}>
            <div>
              <h2 id="workspace-views-heading">Inside the Data Workspace</h2>
              <p>Three focused views built into every cluster workspace.</p>
            </div>
          </header>

          <div className={styles.gridThree}>
            <article className={styles.card}>
              <div className={styles.cardTitle}>
                <Table size={20} aria-hidden="true" />
                <h3>Explorer</h3>
              </div>
              <p>Browse schemas and tables across one or more connected databases from a unified grid.</p>
              <ul className={styles.list}>
                <li><Check size={15} aria-hidden="true" /><span>Filter and sort rows across selected sources.</span></li>
                <li><Check size={15} aria-hidden="true" /><span>Export inspected rows to CSV and manage table records with confirmation.</span></li>
              </ul>
            </article>

            <article className={styles.card}>
              <div className={styles.cardTitle}>
                <Code size={20} aria-hidden="true" />
                <h3>SQL Editor</h3>
              </div>
              <p>Write targeted SQL statements with multi-tab query drafts and explicit write safeguards.</p>
              <ul className={styles.list}>
                <li><Check size={15} aria-hidden="true" /><span>Statement picker when multiple SQL statements are present.</span></li>
                <li><Check size={15} aria-hidden="true" /><span>Policy confirmation dialog before executing data-modifying statements.</span></li>
              </ul>
            </article>

            <article className={styles.card}>
              <div className={styles.cardTitle}>
                <Columns size={20} aria-hidden="true" />
                <h3>Schema</h3>
              </div>
              <p>Inspect table columns, keys, and foreign-key relationships in both diagram and table-detail views.</p>
              <ul className={styles.list}>
                <li><Check size={15} aria-hidden="true" /><span>Interactive schema diagram with pan, minimap, and relationship wires.</span></li>
                <li><Check size={15} aria-hidden="true" /><span>Structured table-details view for quick column and type inspection.</span></li>
              </ul>
            </article>
          </div>
        </section>

        <section className={styles.banner}>
          <div>
            <h2>Ready to connect your first database?</h2>
            <p>Connect an AWS RDS, Neon, Supabase, or MongoDB Atlas instance inside your cluster to inspect schemas and browse data.</p>
          </div>
          <div className={styles.actions}>
            <Link href="/docs"><ShieldCheck size={15} aria-hidden="true" /> Read docs</Link>
            <Link className={styles.primary} href="/authenticate/register">Start your cluster</Link>
          </div>
        </section>
      </main>
    </div>
  );
}
