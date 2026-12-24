import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowsClockwise, ArrowsLeftRight, Check, Database, GridFour, LockKey, ShieldCheck } from "@/components/site/ssr-icons";
import { featureCopy, providerMarks } from "@/lib/landing/product-copy";
import styles from "@/components/marketing/product-page.module.css";

export const metadata: Metadata = {
  title: "Distributed Infrastructure — Pollybase",
  description: "Explore RAID-inspired sharding, replication policies, live migrations, and multi-provider database orchestration in Pollybase.",
};

const shardingFeature = featureCopy.shards;
const replicationFeature = featureCopy.replication;
const warehouseFeature = featureCopy.warehouse;

export default function DistributedInfrastructurePage() {
  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <div className={styles.heroInner}>
          <span className={styles.eyebrow}><GridFour size={14} aria-hidden="true" /> Product · Distributed infrastructure</span>
          <h1>Distributed database orchestration across your own providers.</h1>
          <p>
            Connect existing PostgreSQL, MySQL, MongoDB, and analytical engines across AWS RDS, Neon, Supabase, and MongoDB Atlas. Configure RAID-inspired sharding, replication pipelines, and guarded migrations while keeping your data in your own accounts.
          </p>
          <div className={styles.actions}>
            <Link className={styles.primary} href="/authenticate/register">Start your cluster <ArrowRight size={15} aria-hidden="true" /></Link>
            <Link href="/docs/guides/topology">Read topology guide</Link>
            <Link href="/pricing">Compare plans</Link>
          </div>
        </div>
      </section>

      <main className={styles.container}>
        <section className={styles.section} aria-labelledby="capabilities-heading">
          <header className={styles.sectionHeader}>
            <div>
              <h2 id="capabilities-heading">Core orchestration capabilities</h2>
              <p>Built around explicit draft validation, transparent routing policies, and provider-neutral connections.</p>
            </div>
          </header>

          <div className={styles.grid}>
            <article className={styles.card}>
              <div className={styles.cardTitle}>
                <GridFour size={20} aria-hidden="true" />
                <h3>{shardingFeature.title}</h3>
              </div>
              <p>{shardingFeature.detail}</p>
              <ul className={styles.list}>
                <li><Check size={15} aria-hidden="true" /><span>Hash and range shard placement across compatible connected databases.</span></li>
                <li><Check size={15} aria-hidden="true" /><span>Hotspot detection and rebalance previews before cutover.</span></li>
              </ul>
            </article>

            <article className={styles.card}>
              <div className={styles.cardTitle}>
                <ArrowsClockwise size={20} aria-hidden="true" />
                <h3>{replicationFeature.title}</h3>
              </div>
              <p>{replicationFeature.detail}</p>
              <ul className={styles.list}>
                <li><Check size={15} aria-hidden="true" /><span>Synchronous and asynchronous replication modes tailored per workload.</span></li>
                <li><Check size={15} aria-hidden="true" /><span>Replication lag visibility and guarded failover review.</span></li>
              </ul>
            </article>

            <article className={styles.card}>
              <div className={styles.cardTitle}>
                <ArrowsLeftRight size={20} aria-hidden="true" />
                <h3>Live Migrations</h3>
              </div>
              <p>Preflight schema checks, change data capture, and guarded cutover workflows for moving tables safely between connected databases.</p>
              <ul className={styles.list}>
                <li><Check size={15} aria-hidden="true" /><span>Compatibility checks and explicit confirmation before execution.</span></li>
                <li><Check size={15} aria-hidden="true" /><span>Tracks migration progress and verification without modifying external provider accounts outside approved rules.</span></li>
              </ul>
            </article>

            <article className={styles.card}>
              <div className={styles.cardTitle}>
                <LockKey size={20} aria-hidden="true" />
                <h3>Security &amp; Private Connectivity</h3>
              </div>
              <p>Your infrastructure remains in your own cloud accounts, connected over verified transport and encrypted credentials.</p>
              <ul className={styles.list}>
                <li><Check size={15} aria-hidden="true" /><span>Mandatory TLS 1.2+ with certificate and hostname verification during connection tests.</span></li>
                <li><Check size={15} aria-hidden="true" /><span>VPC agents designed to run approved topology changes inside your private network over mTLS.</span></li>
              </ul>
            </article>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="providers-heading">
          <header className={styles.sectionHeader}>
            <div>
              <h2 id="providers-heading">Compatible infrastructure</h2>
              <p>Works with the database engines and hosted providers you already run, plus analytical {warehouseFeature.title.toLowerCase()}.</p>
            </div>
          </header>

          <div className={styles.providerStrip}>
            {providerMarks.map(({ slug, name }) => (
              <span className={styles.providerBadge} key={slug}>
                <Image src={`/providers/${slug}.svg`} alt="" width={20} height={20} />
                {name}
              </span>
            ))}
            <span className={styles.providerBadge}>
              <Database size={18} aria-hidden="true" />
              AWS RDS
            </span>
          </div>
        </section>

        <section className={styles.banner}>
          <div>
            <h2>Review cluster topology documentation</h2>
            <p>See how clusters, database connections, and orchestration policies fit together inside the Pollybase workspace.</p>
          </div>
          <div className={styles.actions}>
            <Link href="/docs/guides/topology"><ShieldCheck size={15} aria-hidden="true" /> Topology guide</Link>
            <Link className={styles.primary} href="/authenticate/login">Open dashboard</Link>
          </div>
        </section>
      </main>
    </div>
  );
}
