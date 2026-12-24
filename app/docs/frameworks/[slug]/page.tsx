import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "@/components/site/ssr-icons";
import FrameworkIcon from "@/components/docs/framework-icon";
import { frameworkParagraphs, frameworks } from "@/lib/docs/content";
import styles from "@/components/docs/docs-page.module.css";

export function generateStaticParams() {
  return frameworks.map(item => ({ slug: item.id }));
}

export async function generateMetadata({ params }: PageProps<"/docs/frameworks/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const item = frameworks.find(entry => entry.id === slug);
  if (!item) return { title: "Framework not found — Pollybase Docs" };
  return {
    title: `${item.name} quickstart — Pollybase Docs`,
    description: `${item.name} (${item.package}) integration reference for Pollybase.`,
  };
}

export default async function FrameworkArticlePage({ params }: PageProps<"/docs/frameworks/[slug]">) {
  const { slug } = await params;
  const index = frameworks.findIndex(entry => entry.id === slug);
  if (index === -1) notFound();
  const item = frameworks[index];
  const prev = index > 0 ? frameworks[index - 1] : null;
  const next = index < frameworks.length - 1 ? frameworks[index + 1] : null;
  const paragraphs = frameworkParagraphs(item);

  return (
    <div className={styles.page} data-docs-article>
      <main className={styles.articleContainer}>
        <nav className={styles.breadcrumb} aria-label="Breadcrumb">
          <Link href="/docs#frameworks"><ArrowLeft size={14} aria-hidden="true" /> Documentation</Link>
          <span aria-hidden="true">/</span>
          <span>{item.group}</span>
        </nav>

        <article>
          <header className={styles.articleHeader}>
            <span className={styles.articleEyebrow}>
              <span className={styles.frameworkIcon}><FrameworkIcon id={item.id} /></span>
              {item.group} · Framework reference preview
            </span>
            <h1>{item.name} quickstart</h1>
            <code className={styles.packageBadge}>{item.package}</code>
          </header>

          <div className={styles.articleBody}>
            {paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
          </div>
        </article>

        {(prev || next) && (
          <nav className={styles.articlePager} aria-label="Framework navigation">
            {prev && (
              <Link href={`/docs/frameworks/${prev.id}`} className={styles.pagerLink}>
                <span>Previous integration</span>
                <strong>{prev.name}</strong>
              </Link>
            )}
            {next && (
              <Link href={`/docs/frameworks/${next.id}`} className={`${styles.pagerLink} ${styles.pagerNext}`}>
                <span>Next integration</span>
                <strong>{next.name}</strong>
              </Link>
            )}
          </nav>
        )}

        <footer className={styles.articleFooter}>
          <Link href="/docs#frameworks">Back to frameworks</Link>
          <Link className={styles.primary} href="/authenticate/login">Open dashboard</Link>
        </footer>
      </main>
    </div>
  );
}
