import Link from "next/link";
import { ViewTransition, type ReactNode } from "react";
import PageTransition from "./page-transition";
import styles from "./public-overview.module.css";

type OverviewProps = {
  category: "Platform" | "Build";
  name: string;
  title: string;
  emphasis: string;
  description: string;
  points: readonly string[];
  sectionTitle: string;
  features: readonly { title: string; text: string; id?: string }[];
  detailTitle: string;
  detail: string;
  related?: readonly { href: string; title: string; description: string }[];
  children?: ReactNode;
};

export default function PublicOverview(props: OverviewProps) {
  return <PageTransition><main className={styles.page}>
    <div className={styles.breadcrumb}><Link href="/">Pollybase</Link><span aria-hidden="true">/</span><span>{props.category}</span><span aria-hidden="true">/</span><span aria-current="page">{props.name}</span></div>
    <section className={styles.hero} aria-labelledby="overview-title">
      <ViewTransition name="auth-form" default="none" share={{ "site-navigation": "site-heading-morph", default: "none" }} enter={{ "site-navigation": "site-heading-morph", default: "none" }} exit={{ "site-navigation": "site-heading-morph", default: "none" }}><div className={styles.heroCopy}><p className={styles.eyebrow}>{props.category} · {props.name}</p><h1 id="overview-title">{props.title}<span>{props.emphasis}</span></h1><p className={styles.description}>{props.description}</p></div></ViewTransition>
      <aside className={styles.summary} aria-label={`${props.name} capabilities`}><span className={styles.summaryLabel}>With Pollybase</span><ul>{props.points.map(point => <li key={point}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m5 12 4 4L19 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>{point}</li>)}</ul></aside>
    </section>
    <section className={styles.features} aria-labelledby="capabilities-title"><h2 id="capabilities-title">{props.sectionTitle}</h2><div className={styles.grid}>{props.features.map((item,index) => <article key={item.title} id={item.id}><span className={styles.index}>{String(index+1).padStart(2,"0")}</span><h3>{item.title}</h3><p>{item.text}</p></article>)}</div></section>
    {props.children}
    <section className={styles.detail}><h2>{props.detailTitle}</h2><p>{props.detail}</p></section>
    {!!props.related?.length && <nav className={styles.related} aria-label="Explore more of Pollybase">{props.related.map(item => <Link key={item.href} href={item.href} transitionTypes={["site-navigation"]}><div><strong>{item.title}</strong><span>{item.description}</span></div><svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg></Link>)}</nav>}
  </main></PageTransition>;
}
