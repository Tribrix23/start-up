import { ViewTransition } from "react";
import Link from "next/link";
import { BracketsCurly, CaretRight, Key } from "@phosphor-icons/react/ssr";
import { coreGuides, frameworks } from "@/lib/docs/content";
import { apiGuides } from "@/lib/docs/api-reference";
import { concepts } from "@/lib/docs/concepts";
import DocsSidebar from "./docs-sidebar";
import Quickstart from "./quickstart";
import FrameworkIcon from "./framework-icon";
import styles from "./docs-page.module.css";

function DocsTopologyIcon() {
  return (
    <svg
      width={18}
      height={18}
      viewBox="0 0 256 256"
      fill="none"
      stroke="currentColor"
      strokeWidth={16}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m106 78 12 28m33 14 26-9m-67 33-36 32m73-33 34 26" />
      <circle cx="128" cy="128" r="24" />
      <circle cx="96" cy="56" r="24" />
      <circle cx="200" cy="104" r="24" />
      <circle cx="56" cy="192" r="24" />
      <circle cx="200" cy="184" r="24" />
    </svg>
  );
}

export default function DocsPage({ initialTab }: { initialTab: "agent" | "sdk" }) {
  return (
    <div className={styles.page} data-docs-page>
      <main>
        <section id="hero-docs" className={styles.hero}>
          <div className={styles.heroInner}>
            <ViewTransition
              name="auth-form"
              default="none"
              share={{ "site-navigation": "site-heading-morph", default: "none" }}
              enter={{ "site-navigation": "site-heading-morph", default: "none" }}
              exit={{ "site-navigation": "site-heading-morph", default: "none" }}
            >
              <div className={styles.intro}>
                <h1>Pollybase Docs</h1>
                <p>Learn how to get up and running with Pollybase through tutorials, APIs and platform resources.</p>
                <div className={styles.ctas}>
                  <Link className={styles.primary} href="/docs/getting-started" transitionTypes={["site-navigation"]}>
                    Getting started
                  </Link>
                  <DocsSidebar
                    mobile
                    current="/docs"
                    triggerClassName={styles.topicsTrigger}
                    triggerLabel="All topics"
                  />
                  <a href="#frameworks">Frameworks</a>
                  <a href="#guides">Core guides</a>
                </div>
              </div>
            </ViewTransition>
            <Quickstart key={initialTab} initialTab={initialTab} />
          </div>
        </section>
        <div className={styles.container}>
          <section id="guides" className={styles.guides} aria-label="Core guides">
            {coreGuides.map((guide) => {
              const href = {
                topology: concepts.topology.href,
                authentication: apiGuides.authentication.href,
                api: apiGuides["table-api"].href,
              }[guide.id];
              return (
                <Link key={guide.id} href={href}>
                  <span>
                    {guide.id === "topology" ? (
                      <DocsTopologyIcon />
                    ) : guide.id === "authentication" ? (
                      <Key size={18} aria-hidden />
                    ) : (
                      <BracketsCurly size={18} aria-hidden />
                    )}
                    <strong>{guide.title}</strong>
                    <CaretRight size={14} className={styles.chevron} aria-hidden />
                  </span>
                  <p>{guide.description}</p>
                </Link>
              );
            })}
          </section>
          <section id="frameworks" className={styles.frameworks} aria-labelledby="framework-heading">
            <header>
              <div>
                <h2 id="framework-heading">Connect a framework</h2>
                <p>Start with a quickstart guide to connect your project in minutes.</p>
              </div>
              <span>{frameworks.length} integrations</span>
            </header>
            {(
              [
                { name: "Web", description: "Browser & SSR frameworks" },
                { name: "Mobile", description: "Native & cross-platform SDKs" },
                { name: "Backend", description: "Server-side integrations" },
              ] as const
            ).map((group) => {
              const items = frameworks.filter((item) => item.group === group.name);
              if (!items.length) return null;
              return (
                <section className={styles.group} key={group.name} aria-label={`${group.name} frameworks`}>
                  <div>
                    <h3>{group.name}</h3>
                    <p>{group.description}</p>
                  </div>
                  <div className={styles.cards}>
                    {items.map((item) => (
                      <Link key={item.id} href={item.href}>
                        <span className={styles.frameworkIcon}>
                          <FrameworkIcon id={item.id} />
                        </span>
                        <span className={styles.cardMeta}>
                          <strong>{item.title}</strong>
                          <code>{item.sdk}</code>
                        </span>
                        <CaretRight size={14} className={styles.chevron} aria-hidden />
                      </Link>
                    ))}
                  </div>
                </section>
              );
            })}
          </section>
        </div>
      </main>
    </div>
  );
}
