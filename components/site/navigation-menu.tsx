"use client";

import { startTransition, useRef } from "react";
import Link from "next/link";
import { ArrowRight, CaretDown, Code, Database, DownloadSimple, Plugs, ShieldCheck, Table, TerminalWindow } from "@phosphor-icons/react";
import styles from "./navigation-menu.module.css";

export type NavigationMenuName = "platform" | "build";

const menus = {
  platform: {
    label: "Platform", eyebrow: "THE POLLYBASE WORKSPACE", title: "Your data.\nMore connected.",
    description: "Built-in storage and the databases you already run, brought into one workspace.",
    groups: [
      { title: "Store & connect", items: [
        { title: "PollyDB", description: "Storage partitions for your application.", href: "/product/pollydb", icon: Database },
        { title: "Database connections", description: "Bring PostgreSQL and MongoDB providers.", href: "/product/connections", icon: Plugs },
      ] },
      { title: "Work with your data", items: [
        { title: "Tables & records", description: "Typed tables and flexible JSON records.", href: "/product/pollydb#capabilities-title", icon: Table },
        { title: "Connection security", description: "Verified TLS and encrypted credentials.", href: "/product/connections#connection-security", icon: ShieldCheck },
      ] },
    ],
    footer: "Explore the platform before connecting a database.", footerLink: "Compare plans", footerHref: "/pricing",
  },
  build: {
    label: "Build", eyebrow: "MADE FOR YOUR WORKFLOW", title: "Your stack.\nA clear connection.",
    description: "Connect an application or your terminal with tools built around the Pollybase gateway.",
    groups: [
      { title: "Application tools", items: [
        { title: "SDKs & integrations", description: "A server-side client for your cluster.", href: "/developers/sdk", icon: Code },
        { title: "Framework support", description: "Web, mobile, and backend integrations.", href: "/developers/sdk#capabilities-title", icon: Plugs },
      ] },
      { title: "Terminal tools", items: [
        { title: "Pollybase CLI", description: "Terminal access with browser approval.", href: "/developers/cli", icon: TerminalWindow },
        { title: "CLI downloads", description: "Windows, Linux, and macOS binaries.", href: "/developers/cli#cli-downloads-title", icon: DownloadSimple },
      ] },
    ],
    footer: "Keep cluster keys on your server. Build around your users.", footerLink: "See a server example", footerHref: "/developers/sdk#sdk-example-title",
  },
} as const;

export default function NavigationMenu({ name, expanded, onOpen, onClose, onToggle }: {
  name: NavigationMenuName; expanded: boolean; onOpen: () => void; onClose: () => void; onToggle: () => void;
}) {
  const menu = menus[name];
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const hoverOpened = useRef(false);
  const close = () => { hoverOpened.current = false; onClose(); };
  return <div className={`nav-dropdown ${styles.anchor}`}
    onPointerEnter={event => { if (event.pointerType === "mouse" && !expanded) { hoverOpened.current = true; onOpen(); } }}
    onPointerLeave={event => { if (event.pointerType === "mouse") close(); }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) close(); }}
    onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); close(); trigger.current?.focus(); } }}>
    <button ref={trigger} className={`nav-link ${styles.trigger}`} type="button" aria-expanded={expanded} aria-controls={`site-${name}-menu`}
      onClick={() => { if (hoverOpened.current) { hoverOpened.current = false; onOpen(); } else onToggle(); }}
      onKeyDown={event => { if (event.key === "ArrowDown") { event.preventDefault(); onOpen(); requestAnimationFrame(() => panel.current?.querySelector("a")?.focus()); } }}>
      {menu.label}<CaretDown size={12} aria-hidden="true" />
    </button>
    {expanded && <div ref={panel} id={`site-${name}-menu`} className={styles.panel}>
      <div className={styles.content}>
        <div className={styles.intro}><span className={styles.eyebrow}>{menu.eyebrow}</span><p className={styles.title}>{menu.title}</p><p className={styles.description}>{menu.description}</p><span className={styles.brandNote}><span aria-hidden="true" />POLLYBASE / {menu.label.toUpperCase()}</span></div>
        <div className={styles.groups}>{menu.groups.map(group => <section key={group.title} aria-label={group.title}><h2>{group.title}</h2><div className={styles.items}>{group.items.map(item => <Link key={item.title} href={item.href} transitionTypes={["site-navigation"]} onClick={event => { if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) startTransition(close); }}><span className={styles.icon}><item.icon size={20} aria-hidden="true" /></span><span className={styles.copy}><strong>{item.title}</strong><small>{item.description}</small></span><ArrowRight className={styles.itemArrow} size={14} aria-hidden="true" /></Link>)}</div></section>)}</div>
      </div>
      <div className={styles.footer}><span>{menu.footer}</span><Link href={menu.footerHref} transitionTypes={["site-navigation"]} onClick={close}>{menu.footerLink}<ArrowRight size={14} aria-hidden="true" /></Link></div>
    </div>}
  </div>;
}
