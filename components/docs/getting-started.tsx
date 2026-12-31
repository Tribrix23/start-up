import Breadcrumbs from "@/components/site/breadcrumbs";
import { guideNavigation } from "@/lib/docs/related";
import { sections as documentation } from "@/lib/docs/sidebar";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Lightbulb } from "@phosphor-icons/react/ssr";
import { guides, type Guide } from "@/lib/docs/getting-started";
import { concepts, type Concept } from "@/lib/docs/concepts";
import ConceptPreview from "./concept-preview";
import PageTransition from "@/components/site/page-transition";
import ScrollReveal from "./react-bits/ScrollReveal";
import { CopyButton, ReaderLayout } from "./reader-controls";
import s from "./getting-started.module.css";

export function Tip({ children }: { children: ReactNode }) {
  return (
    <div className={s.note}>
      <Lightbulb size={19} aria-hidden />
      <p>{children}</p>
    </div>
  );
}

type Props = {
  illustration?: ReactNode;
  sections: { id: string; title: string; body: ReactNode }[];
};

export default function GettingStarted(props: Props & { guide: Guide }) {
  return <GuidePage {...props} page={guides[props.guide]} />;
}

export function CoreConcept({ topic, sections }: { topic: Concept; sections: Props["sections"] }) {
  return (
    <GuidePage page={concepts[topic]} sections={sections} illustration={<ConceptPreview topic={topic} />} />
  );
}

const pages = documentation.flatMap(({ items }) => items);
export function GuidePage({ page, illustration, sections }: Props & { page: (typeof pages)[number] }) {
  const guide = Object.entries(guides).find(([, data]) => data.href === page.href)?.[0];
  const topId = guide ? "getting-started" : "overview";
  const title = guide === "overview" ? "Getting started" : page.title;
  const position = pages.findIndex((entry) => entry.href === page.href);
  const previous = pages[position - 1] ?? { href: "/docs", title: "All docs" };
  const next = pages[position + 1] ?? { href: "/docs#guides", title: "Core guides" };
  const navigation = guideNavigation(page.href, previous.href, next.href);
  return (
    <PageTransition>
      <ReaderLayout
        current={page.href}
        entries={[
          { id: topId, title: guide === "overview" ? "Overview" : "At a glance" },
          ...sections.map(({ id, title }) => ({ id, title })),
        ]}
      >
        <article className={s.article} id={topId} data-guide={guide ?? page.href.split("/").pop()}>
          <header>
            <div className={s.toolbar}>
              <Breadcrumbs path={page.href} title={title}
                article={{ description: page.description, section: navigation.section }} />
              <CopyButton />
            </div>
            <h1>{title}</h1>
            <p className={s.lead}>{page.description}</p>
          </header>
          {illustration}
          {sections.map(({ id, title, body }, index) => (
            <section key={id} id={id} aria-labelledby={id + "-title"}>
              <h2 id={id + "-title"}>
                <Link href={"#" + id}>
                  {guide && guide !== "overview" && guide !== "how" && (
                    <span className={s.step} aria-hidden="true" data-step={index + 1} />
                  )}
                  <ScrollReveal>{title}</ScrollReveal>
                </Link>
              </h2>
              {body}
            </section>
          ))}
          <nav className={s.related} aria-label="Related guides">
            <strong>Related guides</strong>
            {navigation.related.map(item => (
              <Link key={item.href} href={item.href} prefetch={false}>
                <span>{item.title}<ArrowRight size={14} aria-hidden /></span>
                <small>{item.description}</small>
              </Link>
            ))}
          </nav>
          <footer>
            <Link href={previous.href}>
              <ArrowLeft size={16} />
              {previous.title}
            </Link>
            <Link href={next.href}>
              {next.title}
              <ArrowRight size={16} />
            </Link>
          </footer>
        </article>
      </ReaderLayout>
    </PageTransition>
  );
}
