import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BracketsCurly, Key, TopologyIcon } from "@/components/site/ssr-icons";
import { coreGuides } from "@/lib/docs/content";
import styles from "@/components/docs/docs-page.module.css";

export function generateStaticParams() {
  return coreGuides.map(guide => ({ slug: guide.id }));
}

export async function generateMetadata({ params }: PageProps<"/docs/guides/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const guide = coreGuides.find(item => item.id === slug);
  if (!guide) return { title: "Guide not found — Pollybase Docs" };
  return {
    title: `${guide.title} — Pollybase Docs`,
    description: guide.description,
  };
}

export default async function GuideArticlePage({ params }: PageProps<"/docs/guides/[slug]">) {
  const { slug } = await params;
  const index = coreGuides.findIndex(item => item.id === slug);
  if (index === -1) notFound();
  const guide = coreGuides[index];
  const prev = index > 0 ? coreGuides[index - 1] : null;
  const next = index < coreGuides.length - 1 ? coreGuides[index + 1] : null;

  return (
    <div className={styles.page} data-docs-article>
      <main className={styles.articleContainer}>
        <nav className={styles.breadcrumb} aria-label="Breadcrumb">
          <Link href="/docs"><ArrowLeft size={14} aria-hidden="true" /> Documentation</Link>
          <span aria-hidden="true">/</span>
          <span>Core guide</span>
        </nav>

        <article>
          <header className={styles.articleHeader}>
            <span className={styles.articleEyebrow}>
              {guide.id === "topology" ? <TopologyIcon size={16} /> : guide.id === "authentication" ? <Key size={16} /> : <BracketsCurly size={16} />}
              Core guide
            </span>
            <h1>{guide.title}</h1>
            <p className={styles.articleLead}>{guide.description}</p>
          </header>

          <div className={styles.articleBody}>
            {guide.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
          </div>
        </article>

        {(prev || next) && (
          <nav className={styles.articlePager} aria-label="Guide navigation">
            {prev && (
              <Link href={`/docs/guides/${prev.id}`} className={styles.pagerLink}>
                <span>Previous guide</span>
                <strong>{prev.title}</strong>
              </Link>
            )}
            {next && (
              <Link href={`/docs/guides/${next.id}`} className={`${styles.pagerLink} ${styles.pagerNext}`}>
                <span>Next guide</span>
                <strong>{next.title}</strong>
              </Link>
            )}
          </nav>
        )}

        <footer className={styles.articleFooter}>
          <Link href="/docs">Back to all docs</Link>
          <Link className={styles.primary} href="/authenticate/login">Open dashboard</Link>
        </footer>
      </main>
    </div>
  );
}
