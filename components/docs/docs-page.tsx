"use client";

import { ViewTransition } from "react";
import Link from "next/link";
import { BracketsCurly, Key } from "@phosphor-icons/react";
import TopologyIcon from "@/components/dashboard/topology-icon";
import { coreGuides, frameworks } from "@/lib/docs/content";
import { apiGuides } from "@/lib/docs/api-reference";
import { concepts } from "@/lib/docs/concepts";
import Quickstart from "./quickstart";
import FrameworkIcon from "./framework-icon";
import styles from "./docs-page.module.css";

export default function DocsPage({ initialTab }: { initialTab: "agent" | "sdk" }) {
  return <div className={styles.page} data-docs-page>
    <main>
      <section id="hero-docs" className={styles.hero}><div className={styles.heroInner}>
        <ViewTransition name="auth-form" default="none" share={{ "site-navigation": "site-heading-morph", default: "none" }} enter={{ "site-navigation": "site-heading-morph", default: "none" }} exit={{ "site-navigation": "site-heading-morph", default: "none" }}><div className={styles.intro}><h1>Pollybase Docs</h1><p>Connect a database, query your first table and integrate the Pollybase gateway with your application.</p><div className={styles.ctas}><Link className={styles.primary} href="/docs/getting-started" transitionTypes={["site-navigation"]}>Getting started</Link><a href="#frameworks">Frameworks</a><Link href="/docs/resources/postgres-pagination">PostgreSQL example</Link></div></div></ViewTransition>
        <Quickstart key={initialTab} initialTab={initialTab} />
      </div></section>
      <div className={styles.container}>
        <section id="guides" className={styles.guides} aria-label="Core guides">
          {coreGuides.map((guide) => {
            const content = <>
              <span>{guide.id === "topology" ? <TopologyIcon /> : guide.id === "authentication" ? <Key size={18} /> : <BracketsCurly size={18} />}<strong>{guide.title}</strong></span>
              <p>{guide.description}</p>
            </>;
            const href = { topology: concepts.topology.href, authentication: apiGuides.authentication.href, api: apiGuides["table-api"].href }[guide.id];
            return <Link key={guide.id} href={href}>{content}</Link>;
          })}
        </section>
        <section id="frameworks" className={styles.frameworks} aria-labelledby="framework-heading"><header><div><h2 id="framework-heading">Connect a framework</h2><p>Start with a quickstart guide to connect your project in minutes.</p></div><span>{frameworks.length} integrations</span></header>
          {([{ name: "Web", description: "Browser & SSR frameworks" }, { name: "Mobile", description: "Native & cross-platform SDKs" }, { name: "Backend", description: "Server-side integrations" }] as const).map(group => {
            const items = frameworks.filter(item => item.group === group.name);
            if (!items.length) return null;
            return <section className={styles.group} key={group.name} aria-label={`${group.name} frameworks`}><div><h3>{group.name}</h3><p>{group.description}</p></div><div className={styles.cards}>{items.map(item => <Link key={item.id} href={item.href}><span className={styles.frameworkIcon}><FrameworkIcon id={item.id} /></span><span><strong>{item.title}</strong><code>{item.sdk}</code></span></Link>)}</div></section>;
          })}
        </section>
      </div>
    </main>
  </div>;
}




