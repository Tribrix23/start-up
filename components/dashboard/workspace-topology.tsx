"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowsOut, Database, MagicWand, Plus, TreeStructure } from "@phosphor-icons/react";
import { previewDatabases } from "@/lib/dashboard/workspace-preview";
import ConnectionIcon from "./connection-icon";
import TopologyIcon from "./topology-icon";
import styles from "./workspace-topology.module.css";

export default function WorkspaceTopology({ databasesHref, policiesHref, connected }: { databasesHref: string; policiesHref: string; connected: boolean }) {
  const nodes = connected ? previewDatabases : [];
  const [layout, setLayout] = useState<"grid" | "column">("grid");
  return <div className={styles.workspace}>
    <header className={styles.toolbar}>
      <div className={styles.title}><h1>Topology</h1><span>{nodes.length} nodes · 0 edges</span></div>
      <div className={styles.actions}>
        <Link className={styles.primary} href={databasesHref}><Plus size={16} />Add database</Link>
        <button type="button" disabled={!nodes.length} onClick={() => setLayout("grid")}><ArrowsOut size={16} />Fit view</button>
        <button type="button" disabled={!nodes.length} onClick={() => setLayout(layout === "grid" ? "column" : "grid")}><MagicWand size={16} />Auto-layout</button>
        <Link href={policiesHref}><TreeStructure size={16} />Policies</Link>
      </div>
    </header>
    <div className={styles.split}>
      <aside className={styles.palette} aria-label="Topology node palette">
        <div className={styles.paletteTitle}><h2>Connected nodes</h2><span>{nodes.length}</span></div>
        {nodes.length ? <ul>{nodes.map(node => <li key={node.name}><Database size={17} /><div><strong>{node.name}</strong><span>{node.provider}</span></div></li>)}</ul> : <p>Connected databases appear here. Dragging or linking two nodes opens the policy configuration editor.</p>}
        <div className={styles.keyboard}><h2>Keyboard linking</h2><p>Available once two or more compatible databases are connected.</p></div>
      </aside>
      <section className={styles.canvas} aria-label="Topology canvas">
        {nodes.length ? <div className={`${styles.nodes} ${layout === "column" ? styles.column : ""}`}><p className={styles.preview}>Design preview · No policies configured</p>{nodes.map(node => <article key={node.name}><Database size={24} /><div><h2>{node.name}</h2><p>{node.provider} · {node.role}</p></div></article>)}</div> : <div className={styles.empty}>
          <span className={styles.icon}><TopologyIcon /></span>
          <div><h2>Empty topology canvas</h2><p>Connect at least one database to place it on the canvas. Connect two or more to draw Replication, Sharding, Routing, or Resilience policies.</p></div>
          <Link className={styles.primary} href={databasesHref}><ConnectionIcon />Connect database</Link>
        </div>}
      </section>
    </div>
  </div>;
}
