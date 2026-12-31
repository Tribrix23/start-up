import Link from "next/link";
import { headers } from "next/headers";
import { siteOrigin } from "@/lib/site-metadata";
import styles from "./breadcrumbs.module.css";

type Props = {
  path: string;
  title: string;
  article?: { description: string; section: string };
};

export default async function Breadcrumbs({ path, title, article }: Props) {
  const trail = [
    { path: "/", title: "Pollybase" },
    ...(article ? [{ path: "/docs", title: "Docs" }] : []),
    { path, title },
  ];
  const url = siteOrigin + path;
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        "@id": url + "#breadcrumbs",
        itemListElement: trail.map((item, i) => ({
          "@type": "ListItem", position: i + 1, name: item.title, item: siteOrigin + item.path,
        })),
      },
      ...(article ? [{
        "@type": "TechArticle",
        "@id": url + "#article",
        mainEntityOfPage: url,
        headline: title,
        description: article.description,
        articleSection: article.section,
        inLanguage: "en",
        publisher: { "@id": siteOrigin + "/#organization" },
      }] : []),
    ],
  };
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <>
      <script type="application/ld+json" nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />
      <nav aria-label="Breadcrumb" className={styles.trail}>
        {trail.map(item => item.path === path
          ? <span key={path} aria-current="page">{title}</span>
          : <Link key={item.path} href={item.path} transitionTypes={["site-navigation"]}>{item.title}</Link>)}
      </nav>
    </>
  );
}
