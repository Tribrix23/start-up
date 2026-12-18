"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Copy, Key, Plus, PuzzlePiece, ShieldCheck, SlidersHorizontal, X } from "@phosphor-icons/react";
import styles from "./workspace-settings.module.css";

const sections = [
  { id: "general", label: "General", Icon: SlidersHorizontal },
  { id: "security", label: "Security", Icon: ShieldCheck },
  { id: "keys", label: "API Keys", Icon: Key },
  { id: "integrations", label: "Integrations", Icon: PuzzlePiece },
] as const;

const integrations = [
  { name: "Slack Alerts", description: "Deliver failover and threshold alerts to a channel." },
  { name: "PagerDuty", description: "Route critical connectivity incidents to on-call teams." },
  { name: "Datadog Telemetry", description: "Stream gateway metrics and query latency histograms." },
  { name: "Custom Webhook", description: "Signed HTTPS payloads for cluster lifecycle events." },
];

export default function WorkspaceSettings({ name, clusterId, homeHref }: { name: string; clusterId: string; homeHref: string }) {
  const [selected, setSelected] = useState(0);
  const [saved, setSaved] = useState({ name, description: "", region: "us-east-1", maintenance: "sunday" });
  const [draft, setDraft] = useState(saved);
  const [status, setStatus] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  function preview(action: string) { setNotice(action); dialog.current?.showModal(); }
  async function copyId() {
    try { await navigator.clipboard.writeText(clusterId); setCopyStatus("Copied"); }
    catch { setCopyStatus("Copy unavailable. Select the Cluster ID to copy it."); }
  }
  return <div className={styles.workspace}>
    <aside className={styles.navigation} aria-label="Cluster settings navigation">
      <div className={styles.navHeader}><Link href={homeHref}><ArrowLeft size={16} />Back to cluster</Link><strong>Cluster Settings</strong></div>
      <span className={styles.category}>Configuration</span>
      <div className={styles.tabs} role="tablist" aria-label="Settings sections" aria-orientation="vertical">
        {sections.map(({ id: sectionId, label, Icon }, index) => <button type="button" key={sectionId} role="tab" id={`${id}-tab-${sectionId}`} aria-selected={selected === index} aria-controls={`${id}-panel-${sectionId}`} tabIndex={selected === index ? 0 : -1} ref={node => { tabs.current[index] = node; }} onClick={() => setSelected(index)} onKeyDown={event => {
          let next = index;
          if (event.key === "ArrowDown") next = (index + 1) % sections.length;
          else if (event.key === "ArrowUp") next = (index + sections.length - 1) % sections.length;
          else if (event.key === "Home") next = 0;
          else if (event.key === "End") next = sections.length - 1;
          else return;
          event.preventDefault(); setSelected(next); tabs.current[next]?.focus();
        }}><Icon size={18} />{label}</button>)}
      </div>
    </aside>
    <div className={styles.content}>
      <section className={styles.section} hidden={selected !== 0} role="tabpanel" tabIndex={0} id={`${id}-panel-general`} aria-labelledby={`${id}-tab-general`}>
        <header><h1>General Settings</h1><p>General configuration, cluster metadata, maintenance window, and lifecycle controls.</p></header>
        <form className={styles.card} onSubmit={event => { event.preventDefault(); setSaved(draft); setStatus("Preview changes saved for this page session. No live cluster configuration was changed."); }}>
          <div className={styles.row}><div><label htmlFor="settings-name">Cluster name</label><p>Displayed across your cluster directory and switcher.</p></div><input id="settings-name" required minLength={2} maxLength={63} pattern="[a-zA-Z0-9][a-zA-Z0-9 _\-]{1,62}" value={draft.name} onChange={event => { setDraft({ ...draft, name: event.target.value }); setStatus(""); }} /></div>
          <div className={styles.row}><div><label htmlFor="settings-cluster-id">Cluster ID</label><p>Immutable reference used in API routes and SDKs.</p></div><div className={styles.copy}><input id="settings-cluster-id" readOnly value={clusterId} /><button type="button" onClick={copyId}><Copy size={16} />{copyStatus === "Copied" ? "Copied" : "Copy"}</button></div></div>
          {copyStatus && <p className={styles.feedback} role="status">{copyStatus}</p>}
          <div className={styles.row}><div><label htmlFor="settings-description">Description</label><p>Optional note describing this orchestration boundary.</p></div><textarea id="settings-description" rows={2} maxLength={1000} placeholder="e.g. Primary multi-region orchestration cluster for core transactional databases" value={draft.description} onChange={event => { setDraft({ ...draft, description: event.target.value }); setStatus(""); }} /></div>
          <div className={styles.row}><div><label htmlFor="settings-region">Control-plane region</label><p>Primary region hosting gateway routing and telemetry collection.</p></div><select id="settings-region" value={draft.region} onChange={event => { setDraft({ ...draft, region: event.target.value }); setStatus(""); }}><option value="us-east-1">us-east-1 (N. Virginia)</option><option value="eu-west-1">eu-west-1 (Ireland)</option><option value="ap-southeast-1">ap-southeast-1 (Singapore)</option></select></div>
          <div className={styles.row}><div><label htmlFor="settings-maintenance">Maintenance window</label><p>Preferred UTC window for control-plane updates.</p></div><select id="settings-maintenance" value={draft.maintenance} onChange={event => { setDraft({ ...draft, maintenance: event.target.value }); setStatus(""); }}><option value="sunday">Sundays · 02:00 – 04:00 UTC</option><option value="saturday">Saturdays · 03:00 – 05:00 UTC</option><option value="wednesday">Wednesdays · 04:00 – 06:00 UTC</option></select></div>
          <div className={styles.row}><div><strong>Created</strong><p>Timestamp when this cluster boundary was initialized.</p></div><span className={styles.mono}>Not available in this preview</span></div>
          <footer><span>UI preview · Changes apply to this form only</span><div><button type="button" onClick={() => { setDraft(saved); setStatus("Unsaved changes discarded."); }}>Cancel</button><button className={styles.primary} type="submit">Save changes</button></div></footer>
          {status && <p className={styles.feedback} role="status">{status}</p>}
        </form>
        <div className={styles.actionCard}><div><h2>Pause orchestration gateway</h2><p>Temporarily suspends gateway routing and scheduled automation without disconnecting databases.</p></div><button type="button" onClick={() => preview("Pause cluster")}>Pause cluster</button></div>
        <div className={`${styles.actionCard} ${styles.danger}`}><div><h2>Delete cluster configuration</h2><p>Removes this Pollybase cluster boundary and its policies. Externally hosted databases are not deleted.</p></div><button type="button" onClick={() => preview("Delete cluster")}>Delete cluster</button></div>
      </section>
      <section className={styles.section} hidden={selected !== 1} role="tabpanel" tabIndex={0} id={`${id}-panel-security`} aria-labelledby={`${id}-tab-security`}>
        <header><h1>Security</h1><p>TLS enforcement, network IP allowlists, and credential encryption policies for this cluster.</p></header>
        <div className={styles.card}>
          {[{ title: "Require TLS for all connected databases", description: "Rejects unencrypted database connections during verification and policy execution.", status: "TLS required" }, { title: "Verify provider SSL certificates", description: "Validates CA chains against trusted root certificates before opening pooled sessions.", status: "Verification on" }].map(item => <div key={item.title} className={styles.securityRow}><label><input type="checkbox" checked disabled /><div><strong>{item.title}</strong><p>{item.description}</p></div></label><span className={`${styles.badge} ${styles.successBadge}`}>{item.status} · preview</span></div>)}
          <div className={styles.securityRow}><div><strong>Credential envelope encryption</strong><p>Planned protection for database connection strings at rest, with secrets excluded from browser responses.</p></div><span className={styles.badge}>AES-256-GCM · planned</span></div>
        </div>
        <div className={styles.card}><div className={styles.cardHeader}><div><h2>IP Allowlist</h2><p>Restrict gateway and API access to specific CIDR blocks.</p></div><button type="button" onClick={() => preview("Add CIDR rule")}><Plus size={16} />Add CIDR rule</button></div><div className={styles.tableScroll} role="region" aria-label="IP allowlist rules" tabIndex={0}><table><thead><tr>{["CIDR Block", "Description", "Added"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody><tr><td colSpan={3}>No IP allowlist rules configured. Network enforcement is not available in this UI preview.</td></tr></tbody></table></div></div>
      </section>
      <section className={styles.section} hidden={selected !== 2} role="tabpanel" tabIndex={0} id={`${id}-panel-keys`} aria-labelledby={`${id}-tab-keys`}>
        <header><h1>API Keys</h1><p>Scoped keys for programmatic cluster orchestration and gateway access. Key creation requires a connected backend.</p></header>
        {(["development", "production"] as const).map(kind => <section className={styles.card} key={kind} aria-label={`${kind === "development" ? "Development" : "Production"} keys`}><div className={styles.cardHeader}><div><h2>{kind === "development" ? "Development" : "Production"} keys <span className={`${styles.badge} ${kind === "production" ? styles.warningBadge : ""}`}>{kind === "development" ? "DEV" : "PROD"}</span></h2><p>{kind === "development" ? "Non-production keys scoped to staging branches and local testing." : "Restricted keys for production services and automated orchestration pipelines."}</p></div><button className={kind === "production" ? styles.primary : undefined} type="button" onClick={() => preview(`Create ${kind} key`)}><Plus size={16} />Create {kind} key</button></div><div className={styles.tableScroll} role="region" aria-label={`${kind} API keys`} tabIndex={0}><table><thead><tr>{["Name", "Key", "Scope", "Created", "Last used"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody><tr><td colSpan={5}>No {kind} keys created yet.</td></tr></tbody></table></div></section>)}
      </section>
      <section className={styles.section} hidden={selected !== 3} role="tabpanel" tabIndex={0} id={`${id}-panel-integrations`} aria-labelledby={`${id}-tab-integrations`}>
        <header><h1>Integrations</h1><p>Supported alerting webhooks and observability adapters for this cluster.</p></header>
        <section className={styles.adapters} aria-labelledby={`${id}-adapters`}><h2 id={`${id}-adapters`}>Available adapters</h2><div className={styles.integrations}>{integrations.map(item => <article className={styles.actionCard} key={item.name}><div><h3>{item.name}</h3><p>{item.description}</p><span className={styles.integrationStatus}>Not configured</span></div><button type="button" aria-label={`Configure ${item.name}`} onClick={() => preview(`Configure ${item.name}`)}>Configure</button></article>)}</div></section>
      </section>
    </div>
    <dialog className={styles.dialog} ref={dialog} aria-labelledby={`${id}-notice`} onClick={event => { if (event.target === event.currentTarget) { const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.current?.close(); } }}><header><h2 id={`${id}-notice`}>{notice}</h2><button type="button" aria-label="Close preview notice" onClick={() => dialog.current?.close()}><X size={18} /></button></header><p>This action requires a connected backend and is unavailable in this UI preview. No cluster, security settings, API keys, or integrations have been changed.</p><footer><button type="button" onClick={() => dialog.current?.close()}>Close</button></footer></dialog>
  </div>;
}
