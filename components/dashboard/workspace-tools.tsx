"use client";

import { type ReactNode, useState } from "react";
import Link from "next/link";
import { ArrowsLeftRight, Bell, ChartBar, ClockCounterClockwise, CloudArrowUp, Columns, Gauge, HardDrives, Lightning, Play, Plus, Receipt, Table } from "@phosphor-icons/react";
import WorkspaceTabs from "./workspace-tabs";
import base from "./workspace-policies.module.css";
import styles from "./workspace-tools.module.css";

function EmptyState({ icon, title, description, databasesHref }: { icon: ReactNode; title: string; description: string; databasesHref?: string }) {
  return <><span className={base.icon}>{icon}</span><div><h2>{title}</h2><p>{description}</p></div>{databasesHref && <Link className={base.primary} href={databasesHref}>Connect database</Link>}</>;
}

export function WorkspaceAutomation({ databasesHref }: { databasesHref: string }) {
  return <div className={base.policies}>
    <header className={base.header}>
      <div><h1>Automation</h1><p>Scheduled and event-driven orchestration jobs across connected cluster databases.</p></div>
      <button className={styles.disabledAction} type="button" disabled title="Connect a database to enable automation"><Plus size={18} />Create automation</button>
    </header>
    <WorkspaceTabs label="Automation views" items={[
      { id: "rules", label: "Rules", content: <EmptyState icon={<Lightning size={20} />} title="No automation rules configured" description="Connect at least one database before creating scheduled backups, health checks, or policy triggers." databasesHref={databasesHref} /> },
      { id: "runs", label: "Runs", content: <EmptyState icon={<ClockCounterClockwise size={20} />} title="No execution history" description="Automation runs and status outcomes appear here once rules are enabled and executed." /> },
    ]} />
  </div>;
}

export function WorkspaceData({ databasesHref }: { databasesHref: string }) {
  return <div className={base.policies}>
    <header className={base.header}>
      <div><h1>Data Workspace</h1><p>Browse tables, execute targeted SQL queries, and compare schemas across connected databases.</p></div>
      <div className={styles.target}><label htmlFor="data-target">Target:</label><select id="data-target" disabled><option>No database connected</option></select></div>
    </header>
    <WorkspaceTabs label="Data workspace tools" items={[
      { id: "explorer", label: "Explorer", content: <EmptyState icon={<Table size={20} />} title="No database selected" description="Connect a database to inspect schemas, browse table records, and view primary key definitions." databasesHref={databasesHref} /> },
      { id: "sql", label: "SQL", className: styles.sql, content: <><div className={styles.sqlToolbar}><span>Target: none (execution disabled)</span><button className={styles.disabledAction} type="button" disabled><Play size={16} />Execute</button></div><textarea aria-label="SQL query" rows={6} disabled placeholder="-- Connect a database in Databases to run targeted SQL queries." /><p>SQL execution is disabled until a target database is connected.</p></> },
      { id: "schema", label: "Schema", content: <EmptyState icon={<Columns size={20} />} title="Schema inspection & comparison" description="One database permits schema inspection; side-by-side schema comparison requires at least two compatible connected instances." databasesHref={databasesHref} /> },
    ]} />
  </div>;
}

export function WorkspaceOperations({ databasesHref }: { databasesHref: string }) {
  return <div className={base.policies}>
    <header className={base.header}>
      <div><h1>Data Operations</h1><p>Long-running schema/data migrations and verified backup &amp; recovery workflows.</p></div>
      <button className={styles.disabledAction} type="button" disabled title="Connect a database first"><Plus size={18} />New operation</button>
    </header>
    <WorkspaceTabs label="Data operations" items={[
      { id: "migrations", label: "Migrations", content: <EmptyState icon={<ArrowsLeftRight size={20} />} title="No migration jobs" description="Connect compatible source and destination databases to plan, validate, and monitor schema or record migrations." databasesHref={databasesHref} /> },
      { id: "backups", label: "Backups & Recovery", content: <EmptyState icon={<CloudArrowUp size={20} />} title="No backup artifacts" description="Connect a database to configure supported backup schedules or inspect provider-managed recovery points." databasesHref={databasesHref} /> },
    ]} />
  </div>;
}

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
