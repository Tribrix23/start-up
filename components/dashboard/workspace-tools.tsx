"use client";

import { type ReactNode, useState } from "react";
import Link from "next/link";
import { Bell, ChartBar, Gauge, HardDrives, Receipt } from "@phosphor-icons/react";
import WorkspaceTabs from "./workspace-tabs";
import base from "./workspace-policies.module.css";
import styles from "./workspace-tools.module.css";

function EmptyState({ icon, title, description, databasesHref }: { icon: ReactNode; title: string; description: string; databasesHref?: string }) {
  return <><span className={base.icon}>{icon}</span><div><h2>{title}</h2><p>{description}</p></div>{databasesHref && <Link className={base.primary} href={databasesHref}>Connect database</Link>}</>;
}

export { default as WorkspaceData } from "./workspace-data";

export { default as WorkspaceOperations } from "./workspace-operations";

export function WorkspaceMonitoring({ databasesHref }: { databasesHref: string }) {
  return <div className={base.policies}>
    <header className={base.header}>
      <div><h1>Monitoring</h1><p>Cluster throughput, latency percentiles, slow query groups, and database storage usage.</p></div>
      <div className={styles.target}><select aria-label="Monitoring time range" disabled><option>Last 24 hours</option></select></div>
    </header>
    <WorkspaceTabs label="Monitoring views" items={[
      { id: "overview", label: "Overview", className: styles.monitoringOverview, content: <>
        <div className={styles.charts}>{["Query volume by database", "Errors by database"].map(title => <article className={styles.chart} key={title}><header><h2>{title}</h2><span>Bar chart</span></header><div><ChartBar size={24} /><p>Connect a database to start monitoring</p></div></article>)}</div>
        <div className={styles.telemetryNotice}><p>0 databases connected · Telemetry collection starts automatically after your first database is added.</p><Link className={base.primary} href={databasesHref}>Connect database</Link></div>
      </> },
      { id: "performance", label: "Performance", content: <EmptyState icon={<Gauge size={20} />} title="No latency or slow query data" description="Percentile latency trends and horizontal bar charts of slow query groups appear once databases are connected and instrumented." databasesHref={databasesHref} /> },
      { id: "usage", label: "Usage", content: <EmptyState icon={<HardDrives size={20} />} title="No resource usage recorded" description="Storage used by database and read/write operation bars require at least one connected database." databasesHref={databasesHref} /> },
    ]} />
  </div>;
}

export function WorkspaceLogs() {
  const [filter, setFilter] = useState("");
  return <div className={base.policies}>
    <header className={base.header}>
      <div><h1>Logs &amp; Alerts</h1><p>Control-plane audit events, sanitized gateway logs, and cluster alert rules.</p></div>
      <input className={styles.search} type="search" aria-label="Filter events" placeholder="Filter events..." maxLength={200} value={filter} onChange={event => setFilter(event.target.value)} />
    </header>
    <WorkspaceTabs label="Logs and alerts" items={[
      { id: "logs", label: "Logs", content: <EmptyState icon={<Receipt size={20} />} title={filter.trim() ? "No matching events" : "No recorded events"} description={filter.trim() ? "No recorded events match your filter. Clear the search to view all events." : "Control-plane events and gateway logs appear here once databases are connected or policies are applied."} /> },
      { id: "alerts", label: "Alerts", content: <EmptyState icon={<Bell size={20} />} title={filter.trim() ? "No matching alert events" : "No alert events recorded"} description={filter.trim() ? "No alert events match your filter. Clear the search to view all alerts." : "Alert rules evaluate once connected databases report telemetry. Connect a database to configure threshold alerts."} /> },
    ]} />
  </div>;
}
