"use client";

import { useId, useRef, useState } from "react";
import Link from "./workspace-link";
import { ArrowsLeftRight, Clock, Copy, Cpu, Database, TreeStructure } from "@phosphor-icons/react";
import { previewDatabases, previewMetrics } from "@/lib/dashboard/workspace-preview";
import { databaseProviderLabels, type RegisteredDatabase } from "@/lib/clusters/database-overview";
import styles from "./connected-overview.module.css";
import DatabaseProviderIcon from "./database-provider-icon";

export function DatabaseHealthTable({ manageHref, databases }: { manageHref?: string; databases?: RegisteredDatabase[] }) {
  const rows=databases?databases.map(db=>({name:db.name,adapter:db.adapter,provider:databaseProviderLabels[db.adapter]??db.adapter,status:db.status==='connected'?'Verified':'Last test failed',role:'Unassigned',latency:db.status==='connected'?`${db.latencyMs} ms`:'—'})):previewDatabases.map(db=>({...db,adapter:db.provider.includes('Neon')?'neon':db.provider.includes('Mongo')?'mongo':'postgres'}));
  return <section className={styles.health}>
    <div className={styles.panelHeader}><h2>Connected databases</h2>{manageHref && <Link href={manageHref}>Manage all</Link>}</div>
    <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="Connected database health">
      <table><thead><tr>{["Database", "Provider", databases?"Last verification":"Connectivity", "Role", "Latency"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{rows.map(db => <tr key={db.name}><th scope="row"><span className={styles.providerName}><DatabaseProviderIcon adapter={db.adapter} size={16}/><code>{db.name}</code></span></th><td>{db.provider}</td><td><span className={db.status === "Reachable" || db.status === "Verified" ? styles.success : styles.warning}><i />{db.status}</span></td><td>{db.role}</td><td className={db.status === "Elevated lag" ? styles.warning : undefined}>{db.latency}</td></tr>)}</tbody></table>
    </div>
  </section>;
}

export default function ConnectedOverview({ name, topologyHref, databasesHref }: { name: string; topologyHref: string; databasesHref: string }) {
  const [selected, setSelected] = useState(0);
  const [copyState, setCopyState] = useState("");
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  const metric = previewMetrics[selected];
  const endpoint = `https://${name.toLowerCase().replace(/[^a-z0-9-]/g, "-")}.pollybase.io`;
  async function copy() {
    try { await navigator.clipboard.writeText(endpoint); setCopyState("Copied"); }
    catch { setCopyState("Couldn’t copy. Select the address to copy it."); }
  }

  return <>
    <section className={styles.summary}>
      <div className={styles.identity}>
        <div><div className={styles.title}><h1>{name}</h1><span className={styles.success}><i />Healthy</span></div><div className={styles.endpoint}><code>{endpoint}</code><button type="button" onClick={copy}><Copy size={14} />{copyState === "Copied" ? "Copied" : "Copy"}</button></div><span className={styles.copyStatus} role="status">{copyState && copyState !== "Copied" ? copyState : ""}</span></div>
        <div className={styles.facts}>
          {[{ label: "COMPUTE", value: "4 databases · 3 policies", Icon: Cpu }, { label: "TOPOLOGY", value: "Multi-Region Mirror", Icon: TreeStructure }, { label: "LAST MIGRATION", value: "20261217_sharding", Icon: ArrowsLeftRight }, { label: "LAST CHECKED", value: "2m ago", Icon: Clock }].map(({ label, value, Icon }) => <div key={label}><span className={styles.factIcon}><Icon size={18} /></span><div><span>{label}</span><strong>{value}</strong></div></div>)}
        </div>
      </div>
      <div className={styles.topology}><Link href={topologyHref} className={styles.primaryDatabase}><div><span className={styles.databaseIcon}><Database size={19} /></span><div><h2>Primary Database</h2><p>us-east-1 · AWS RDS + Neon</p></div><span className={styles.success}>ACTIVE</span></div><footer><span>CPU 18% · Disk 42% · RAM 58%</span><span>412/1000 conns</span></footer></Link></div>
    </section>
    <section className={styles.analytics}>
      <div className={styles.tabs} role="tablist" aria-label="Cluster telemetry metrics">
        {previewMetrics.map((item, index) => <button key={item.label} id={`${id}-tab-${index}`} ref={element => { tabs.current[index] = element; }} type="button" role="tab" tabIndex={selected === index ? 0 : -1} aria-selected={selected === index} aria-controls={`${id}-chart`} onClick={() => setSelected(index)} onKeyDown={event => {
          let next = index;
          if (event.key === "ArrowRight") next = (index + 1) % previewMetrics.length;
          else if (event.key === "ArrowLeft") next = (index + previewMetrics.length - 1) % previewMetrics.length;
          else if (event.key === "Home") next = 0;
          else if (event.key === "End") next = previewMetrics.length - 1;
          else return;
          event.preventDefault(); setSelected(next); tabs.current[next]?.focus();
        }}><span>{item.label}</span><div><strong>{item.value}</strong><small className={index === 0 ? styles.success : undefined}>{item.change}</small></div></button>)}
      </div>
      <div className={styles.chartPanel} role="tabpanel" id={`${id}-chart`} aria-labelledby={`${id}-tab-${selected}`} tabIndex={0}>
        <div className={styles.chart}><div className={styles.ticks}>{metric.ticks.map(tick => <span key={tick}>{tick}</span>)}</div><svg viewBox="0 0 900 185" preserveAspectRatio="none" role="img" aria-label={`24-hour ${metric.label.toLowerCase()} chart`}><title>{`${metric.label} over the last 24 hours`}</title>{[12, 95, 178].map(y => <line key={y} x1="0" y1={y} x2="900" y2={y} className={styles.gridLine} />)}<path d={`${metric.path} L900,178 L0,178 Z`} className={styles.chartArea} /><path key={selected} d={metric.path} className={styles.chartLine} /></svg></div>
        <div className={styles.times}>{["00:00", "04:00", "08:00", "12:00", "16:00", "20:00", "24:00"].map(time => <span key={time}>{time}</span>)}</div>
      </div>
    </section>
    <section className={styles.barPanels}>
      <div className={styles.panel}><div className={styles.panelHeader}><h2>Queries by database</h2><span>Last 24h</span></div><div className={styles.barChart} role="img" aria-label="Queries by database: us-east-1 742 thousand, eu-west-1 384 thousand, atlas-docs 196 thousand, ap-south-1 107 thousand"><div className={styles.barTicks}><span>800K</span><span>400K</span><span>0</span></div><div className={styles.bars}>{previewDatabases.map(db => <div className={styles.barColumn} key={db.name}><span>{db.queries}K</span><div className={styles.bar} style={{ height: `${db.queries / 800 * 120}px` }} /><small>{db.region}</small></div>)}</div></div></div>
      <div className={styles.panel}><div className={styles.panelHeader}><h2>Database capacity</h2><span>Storage used</span></div><div className={styles.capacities}>{previewDatabases.map(db => <div key={db.name}><div><span>{db.capacityLabel}</span><code>{db.used.toFixed(1)} / {db.capacity} GB</code></div><div role="meter" aria-label={`${db.provider} storage used`} aria-valuemin={0} aria-valuemax={db.capacity} aria-valuenow={db.used} className={styles.track}><span style={{ width: `${db.used / db.capacity * 100}%` }} /></div></div>)}</div></div>
    </section>
    <DatabaseHealthTable manageHref={databasesHref} />
  </>;
}
