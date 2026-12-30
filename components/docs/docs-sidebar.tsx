"use client";

import Link from "next/link";
import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import {
  BookOpen,
  Stack,
  Code,
  GridFour,
  BracketsCurly,
  Table,
  ArrowsOut,
  ChartLine,
  ShieldCheck,
  SlidersHorizontal,
  Wrench,
  Books,
  CaretDown,
  List,
  X,
} from "@phosphor-icons/react";
import { sections } from "@/lib/docs/sidebar";
import s from "./docs-sidebar.module.css";

const icons = [
  BookOpen,
  Stack,
  Code,
  GridFour,
  BracketsCurly,
  Table,
  ArrowsOut,
  ChartLine,
  ShieldCheck,
  SlidersHorizontal,
  Wrench,
  Books,
];

// Move only the navigation's scroll area, never the underlying article.
function revealSection(group: HTMLElement, instant = false) {
  const scroller = group.closest<HTMLElement>("[data-doc-scroll]");
  if (!scroller) return;
  const bounds = scroller.getBoundingClientRect();
  const rect = group.getBoundingClientRect();
  const top = bounds.top + (scroller.querySelector("header")?.offsetHeight ?? 0);
  const offset = Math.min(rect.top - top, Math.max(0, rect.bottom - bounds.bottom));
  if (Math.abs(offset) > 1)
    scroller.scrollBy({
      top: offset,
      behavior:
        instant || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
}

function SectionList({ current, dismiss }: { current: string; dismiss?: () => void }) {
  const prefix = useId();
  const tree = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const selected = tree.current?.querySelector<HTMLElement>('a[aria-current="page"]');
    if (selected) revealSection(selected, true);
  }, [current]);
  const [expanded, setExpanded] = useState<number | null>(() =>
    sections.findIndex((group) => group.items.some((topic) => topic.href === current)),
  );
  return (
    <nav ref={tree} className={s.tree} aria-label="Documentation">
      {sections.map(({ title, items }, index) => {
        const active = expanded === index;
        const Icon = icons[index];
        const id = prefix + "-section-" + index;
        return (
          <div
            key={title}
            className={s.group}
            data-open={active}
            onTransitionEnd={(event) => {
              if (active && event.propertyName === "grid-template-rows") revealSection(event.currentTarget);
            }}
          >
            <h2>
              <button
                className={s.toggle}
                type="button"
                aria-expanded={active}
                aria-controls={id}
                onClick={(event) => {
                  setExpanded(active ? null : index);
                  if (!active && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                    const group = event.currentTarget.closest<HTMLElement>("[data-open]");
                    if (group) requestAnimationFrame(() => revealSection(group));
                  }
                }}
              >
                <Icon size={16} weight={active ? "duotone" : "regular"} aria-hidden />
                {title}
                <CaretDown size={13} aria-hidden />
              </button>
            </h2>
            <div id={id} className={s.panel} inert={!active}>
              <div className={s.clip}>
                <ul>
                  {items.map((topic, i) => {
                    const selected = topic.href === current;
                    return (
                      <li
                        key={topic.title}
                        style={
                          {
                            "--delay": i * 22 + "ms",
                            "--exit": (items.length - i - 1) * 7 + "ms",
                          } as CSSProperties
                        }
                      >
                        <Link
                          href={topic.href}
                          aria-current={selected ? "page" : undefined}
                          onClick={dismiss}
                        >
                          {topic.title}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </div>
        );
      })}
    </nav>
  );
}

export default function DocsSidebar({
  current,
  mobile = false,
  triggerClassName,
  triggerLabel = "Sections",
}: {
  current: string;
  mobile?: boolean;
  triggerClassName?: string;
  triggerLabel?: string;
}) {
  const drawer = useRef<HTMLDialogElement>(null);
  const [visible, setVisible] = useState(false);
  if (!mobile)
    return (
      <div className={s.desktop} data-doc-scroll>
        <SectionList current={current} />
      </div>
    );
  return (
    <>
      <button
        type="button"
        className={triggerClassName ?? s.menu}
        aria-haspopup="dialog"
        onClick={() => {
          setVisible(true);
          drawer.current?.showModal();
        }}
      >
        <List size={17} aria-hidden /> {triggerLabel}
      </button>
      <dialog
        ref={drawer}
        className={s.drawer}
        data-doc-scroll
        aria-label="Documentation sections"
        onClose={(event) => {
          if (event.target === event.currentTarget) setVisible(false);
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) drawer.current?.close();
        }}
      >
        <div>
          <header>
            Documentation
            <button type="button" aria-label="Close sections" onClick={() => drawer.current?.close()}>
              <X size={18} />
            </button>
          </header>
          {visible && <SectionList current={current} dismiss={() => drawer.current?.close()} />}
        </div>
      </dialog>
    </>
  );
}
