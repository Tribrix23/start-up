import Link from "next/link";
import { ArrowRight, BracketsCurly, Key, TopologyIcon } from "@/components/site/ssr-icons";
import { agentSnippet, cliSnippet, coreGuides, frameworks } from "@/lib/docs/content";
import DocsQuickstart from "./docs-quickstart";
import FrameworkIcon from "./framework-icon";
import styles from "./docs-page.module.css";

const GROUPS = [
  { name: "Web", description: "Browser & SSR frameworks" },
  { name: "Mobile", description: "Native & cross-platform SDKs" },
  { name: "Backend", description: "Server-side integrations" },
] as const;

export default function DocsPage() {
  return (
    <div className={styles.page} data-docs-page>
      <main>
        <section id="hero-docs" className={styles.hero}>
          <div className={styles.heroInner}>
            <div className={styles.intro}>
              <h1>Pollybase Docs</h1>
              <p>Learn how to get up and running with Pollybase through tutorials, APIs and platform resources.</p>
              <div className={styles.ctas}>
                <a className={styles.primary} href="#frameworks">Browse frameworks</a>
                <a href="#guides">Core guides</a>
              </div>
            </div>
            <DocsQuickstart agentSnippet={agentSnippet} cliSnippet={cliSnippet} />
          </div>
        </section>

        <div className={styles.container}>
          <section id="guides" className={styles.guides} aria-label="Core guides">
            {coreGuides.map(guide => (
              <Link key={guide.id} href={`/docs/guides/${guide.id}`} className={styles.guideCard}>
                <span>
                  {guide.id === "topology" ? <TopologyIcon /> : guide.id === "authentication" ? <Key size={18} /> : <BracketsCurly size={18} />}
                  <strong>{guide.title}</strong>
                  <ArrowRight size={14} className={styles.guideArrow} aria-hidden="true" />
                </span>
                <p>{guide.description}</p>
              </Link>
            ))}
          </section>

          <section id="frameworks" className={styles.frameworks} aria-labelledby="framework-heading">
            <header>
              <div>
                <h2 id="framework-heading">Connect a framework</h2>
                <p>Start with a quickstart guide to connect your project in minutes.</p>
              </div>
              <span>{frameworks.length} integrations</span>
            </header>
            {GROUPS.map(group => {
              const items = frameworks.filter(item => item.group === group.name);
              if (!items.length) return null;
              return (
                <section className={styles.group} key={group.name} aria-label={`${group.name} frameworks`}>
                  <div>
                    <h3>{group.name}</h3>
                    <p>{group.description}</p>
                  </div>
                  <div className={styles.cards}>
                    {items.map(item => (
                      <Link key={item.id} href={`/docs/frameworks/${item.id}`} className={styles.frameworkCard}>
                        <span className={styles.frameworkIcon}><FrameworkIcon id={item.id} /></span>
                        <span>
                          <strong>{item.name}</strong>
                          <code>{item.package}</code>
                        </span>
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
