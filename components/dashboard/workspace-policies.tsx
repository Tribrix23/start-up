"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowsClockwise, Columns, Path, ShieldCheck } from "@phosphor-icons/react";
import TopologyIcon from "./topology-icon";
import styles from "./workspace-policies.module.css";

const categories = [
  { id: "sharding", label: "Sharding", Icon: Columns, title: "No sharding policies configured", description: "Cross-database sharding and rebalancing require at least two compatible connected database instances." },
  { id: "replication", label: "Replication", Icon: ArrowsClockwise, title: "No replication streams", description: "Connect a source and destination database with logical replication privileges to configure replication." },
  { id: "routing", label: "Routing", Icon: Path, title: "No gateway endpoint or routes provisioned", description: "Query routing and read-distribution load balancing require at least one connected database target." },
  { id: "resilience", label: "Resilience", Icon: ShieldCheck, title: "No failover recovery policies", description: "Resilience and failover policies require a verified primary/replica relationship before promotion safeguards can be configured." },
] as const;

export default function WorkspacePolicies({ topologyHref, databasesHref }: { topologyHref: string; databasesHref: string }) {
  const [selected, setSelected] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  return <div className={styles.policies}>
    <header className={styles.header}>
      <div><h1>Policies</h1><p>Authoritative orchestration policies for sharding, replication, query routing, read distribution, and failover resilience.</p></div>
      <Link className={styles.edit} href={topologyHref}><TopologyIcon />Edit in Topology</Link>
    </header>
    <div className={styles.tabs} role="tablist" aria-label="Policy categories">
      {categories.map((category, index) => <button key={category.id} type="button" role="tab" ref={node => { tabs.current[index] = node; }} id={`${id}-tab-${category.id}`} aria-selected={selected === index} aria-controls={`${id}-panel-${category.id}`} tabIndex={selected === index ? 0 : -1}
        onClick={() => setSelected(index)} onKeyDown={event => {
          let next = index;
          if (event.key === "ArrowRight") next = (index + 1) % categories.length;
          else if (event.key === "ArrowLeft") next = (index + categories.length - 1) % categories.length;
          else if (event.key === "Home") next = 0;
          else if (event.key === "End") next = categories.length - 1;
          else return;
          event.preventDefault(); setSelected(next); tabs.current[next]?.focus();
        }}>{category.label}</button>)}
    </div>
    {categories.map(({ id: categoryId, Icon, title, description }, index) => <section key={categoryId} role="tabpanel" id={`${id}-panel-${categoryId}`} aria-labelledby={`${id}-tab-${categoryId}`} tabIndex={0} hidden={selected !== index} className={styles.panel}>
      <span className={styles.icon}><Icon size={20} /></span>
      <div><h2>{title}</h2><p>{description}</p></div>
      <Link className={styles.primary} href={databasesHref}>Connect database</Link>
    </section>)}
  </div>;
}
