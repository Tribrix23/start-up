"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {useRouter,useSearchParams} from "next/navigation";
import {useDashboard} from "./dashboard-shell";
import {workspacePath,clusterPath} from "@/lib/dashboard/cluster-config";
import { Copy, Plus, X } from "@phosphor-icons/react";
import styles from "./workspace-settings.module.css";
import motion from "./navigation-motion.module.css";
import NavigationIcon from "./navigation-icon";

const sections = [
  { id: "general", label: "General" },
  { id: "security", label: "Security" },
  { id: "keys", label: "API Keys" },
  { id: "integrations", label: "Integrations" },
] as const;

const integrations = [
  { name: "Slack Alerts", description: "Deliver failover and threshold alerts to a channel." },
  { name: "PagerDuty", description: "Route critical connectivity incidents to on-call teams." },
  { name: "Datadog Telemetry", description: "Stream gateway metrics and query latency histograms." },
  { name: "Custom Webhook", description: "Signed HTTPS payloads for cluster lifecycle events." },
];

export default function WorkspaceSettings({ name, clusterId }: { name: string; clusterId: string }) {
  const router=useRouter();const {userId,updateCluster,removeCluster}=useDashboard();
  const query=useSearchParams();
  const [selected, setSelected] = useState(query.get('section')==='keys'?2:0);
  const [saved, setSaved] = useState({ name, description: "", region: "us-east-1", maintenance: "sunday" });
  const [draft, setDraft] = useState(saved);
  const [status, setStatus] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  type Rule={id:string;cidr:string;description:string;createdAt:string};
  const [loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[createdAt,setCreatedAt]=useState(''),[clusterState,setClusterState]=useState(''),[rules,setRules]=useState<Rule[]>([]),[cidr,setCidr]=useState(''),[cidrDescription,setCidrDescription]=useState(''),[confirmation,setConfirmation]=useState(''),[removeRule,setRemoveRule]=useState<Rule|null>(null);
  const api=useCallback(async(action:string,method='GET',body?:unknown)=>{const response=await fetch(`/api/clusters/${clusterId}${action}`,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,cache:'no-store'});const data=await response.json();if(!response.ok)throw new Error(data.error??'Could not update cluster.');return data;},[clusterId]);
  type ClusterKey={id:string;name:string;environment:string;prefix:string;scopes:string[];createdAt:string;lastUsedAt:string|null};
  const [keys,setKeys]=useState<ClusterKey[]>([]),[keysLoading,setKeysLoading]=useState(true),[keyToRevoke,setKeyToRevoke]=useState<ClusterKey|null>(null);
  useEffect(()=>{if(selected!==2)return;let active=true;api('/keys').then(data=>{if(active)setKeys(data.keys);}).catch(error=>{if(active)setStatus(error.message);}).finally(()=>{if(active)setKeysLoading(false);});return()=>{active=false;};},[api,selected]);
  async function refresh(){const data=await api('/settings');const general={name:data.name,description:data.description,region:data.region,maintenance:data.maintenance};setSaved(general);setDraft(general);setCreatedAt(data.createdAt);setClusterState(data.status);setRules(data.rules);setLoaded(true);}
  useEffect(()=>{let active=true;api('/settings').then(data=>{if(!active)return;const general={name:data.name,description:data.description,region:data.region,maintenance:data.maintenance};setSaved(general);setDraft(general);setCreatedAt(data.createdAt);setClusterState(data.status);setRules(data.rules);setLoaded(true);}).catch(error=>{if(active)setStatus(error.message);});return()=>{active=false;};},[api]);
  async function action(work:()=>Promise<void>){if(busy)return;setBusy(true);setStatus('');try{await work();}catch(error){setStatus((error as Error).message);}finally{setBusy(false);}}
  async function save(){await api('/settings','PATCH',draft);setSaved(draft);updateCluster(clusterId,{name:draft.name});setStatus('Cluster settings saved.');if(draft.name!==name){router.replace(workspacePath(userId,draft.name,'settings'));router.refresh();}}
  function openAction(next:string){setStatus('');setNotice(next);setCidr('');setCidrDescription('');setConfirmation('');setRemoveRule(null);dialog.current?.showModal();}
  async function confirmAction(){
   if(notice==='Revoke API key'&&keyToRevoke){await api(`/keys/${keyToRevoke.id}`,'DELETE');const data=await api('/keys');setKeys(data.keys);}
   else if(notice==='Add CIDR rule'){await api('/cidr','POST',{cidr,description:cidrDescription});await refresh();}
   else if(notice==='Remove CIDR rule'&&removeRule){await api(`/cidr/${removeRule.id}`,'DELETE');await refresh();}
   else if(notice==='Delete cluster'){if(confirmation!==saved.name)throw new Error('Type the exact cluster name.');await api('','DELETE',{confirmation});removeCluster(clusterId);dialog.current?.close();router.replace(clusterPath(userId));router.refresh();return;}
   else{await api('/lifecycle','POST',{action:clusterState==='paused'?'resume':'pause'});await refresh();}
   dialog.current?.close();setStatus('Cluster configuration updated.');
  }

  function preview(action: string) { setNotice(action); dialog.current?.showModal(); }
  async function copyId() {
    try { await navigator.clipboard.writeText(clusterId); setCopyStatus("Copied"); }
    catch { setCopyStatus("Copy unavailable. Select the Cluster ID to copy it."); }
  }
  return <div className={styles.workspace}>
    <aside className={styles.navigation} aria-label="Cluster settings navigation">
      <div className={styles.navHeader}><strong>Cluster Settings</strong></div>
      <span className={styles.category}>Configuration</span>
      <div className={styles.tabs} role="tablist" aria-label="Settings sections" aria-orientation="vertical">
        {sections.map(({ id: sectionId, label }, index) => <button type="button" key={sectionId} className={motion.trigger} data-icon-motion={sectionId} role="tab" id={`${id}-tab-${sectionId}`} aria-selected={selected === index} aria-controls={`${id}-panel-${sectionId}`} tabIndex={selected === index ? 0 : -1} ref={node => { tabs.current[index] = node; }} onClick={() => setSelected(index)} onKeyDown={event => {
          let next = index;
          if (event.key === "ArrowDown") next = (index + 1) % sections.length;
          else if (event.key === "ArrowUp") next = (index + sections.length - 1) % sections.length;
          else if (event.key === "Home") next = 0;
          else if (event.key === "End") next = sections.length - 1;
          else return;
          event.preventDefault(); setSelected(next); tabs.current[next]?.focus();
        }}><NavigationIcon name={sectionId} />{label}</button>)}
      </div>
    </aside>
    <div className={styles.content}>{selected!==0&&status&&<p className={styles.feedback} role="status">{status}</p>}
      <section className={styles.section} hidden={selected !== 0} role="tabpanel" tabIndex={0} id={`${id}-panel-general`} aria-labelledby={`${id}-tab-general`}>
        <header><h1>General Settings</h1><p>General configuration, cluster metadata, maintenance window, and lifecycle controls.</p></header>
        <form className={styles.card} onSubmit={event => { event.preventDefault(); void action(save); }}>
          <div className={styles.row}><div><label htmlFor="settings-name">Cluster name</label><p>Displayed across your cluster directory and switcher.</p></div><input id="settings-name" disabled={!loaded||busy} required minLength={2} maxLength={63} pattern="[a-zA-Z0-9][a-zA-Z0-9 _\-]{1,62}" value={draft.name} onChange={event => { setDraft({ ...draft, name: event.target.value }); setStatus(""); }} /></div>
          <div className={styles.row}><div><label htmlFor="settings-cluster-id">Cluster ID</label><p>Immutable reference used in API routes and SDKs.</p></div><div className={styles.copy}><input id="settings-cluster-id" readOnly value={clusterId} /><button type="button" onClick={copyId}><Copy size={16} />{copyStatus === "Copied" ? "Copied" : "Copy"}</button></div></div>
          {copyStatus && <p className={styles.feedback} role="status">{copyStatus}</p>}
          <div className={styles.row}><div><label htmlFor="settings-description">Description</label><p>Optional note describing this orchestration boundary.</p></div><textarea id="settings-description" disabled={!loaded||busy} rows={2} maxLength={1000} placeholder="e.g. Primary multi-region orchestration cluster for core transactional databases" value={draft.description} onChange={event => { setDraft({ ...draft, description: event.target.value }); setStatus(""); }} /></div>
          <div className={styles.row}><div><label htmlFor="settings-region">Control-plane region</label><p>Primary region hosting gateway routing and telemetry collection.</p></div><select id="settings-region" disabled={!loaded||busy} value={draft.region} onChange={event => { setDraft({ ...draft, region: event.target.value }); setStatus(""); }}><option value="us-east-1">us-east-1 (N. Virginia)</option><option value="eu-west-1">eu-west-1 (Ireland)</option><option value="ap-southeast-1">ap-southeast-1 (Singapore)</option></select></div>
          <div className={styles.row}><div><label htmlFor="settings-maintenance">Maintenance window</label><p>Preferred UTC window for control-plane updates.</p></div><select id="settings-maintenance" disabled={!loaded||busy} value={draft.maintenance} onChange={event => { setDraft({ ...draft, maintenance: event.target.value }); setStatus(""); }}><option value="sunday">Sundays · 02:00 – 04:00 UTC</option><option value="saturday">Saturdays · 03:00 – 05:00 UTC</option><option value="wednesday">Wednesdays · 04:00 – 06:00 UTC</option></select></div>
          <div className={styles.row}><div><strong>Created</strong><p>Timestamp when this cluster boundary was initialized.</p></div><span className={styles.mono}>{createdAt?new Date(createdAt).toLocaleString():"Loading…"}</span></div>
          <footer><span>{loaded?"Changes are saved to this cluster":"Loading cluster settings…"}</span><div><button type="button" onClick={() => { setDraft(saved); setStatus("Unsaved changes discarded."); }}>Cancel</button><button className={styles.primary} disabled={!loaded||busy} type="submit">Save changes</button></div></footer>
          {status && <p className={styles.feedback} role="status">{status}</p>}
        </form>
        <div className={styles.actionCard}><div><h2>Pause orchestration gateway</h2><p>Pause new programmatic connections without deleting connected provider databases. Gateway routing is not deployed by this settings service.</p></div><button type="button" disabled={!loaded||busy} onClick={()=>openAction(clusterState==='paused'?'Resume cluster':'Pause cluster')}>{clusterState==='paused'?'Resume cluster':'Pause cluster'}</button></div>
        <div className={`${styles.actionCard} ${styles.danger}`}><div><h2>Delete cluster configuration</h2><p>Removes this Pollybase cluster boundary and its policies. Externally hosted databases are not deleted.</p></div><button type="button" disabled={!loaded||busy} onClick={() => openAction("Delete cluster")}>Delete cluster</button></div>
      </section>
      <section className={styles.section} hidden={selected !== 1} role="tabpanel" tabIndex={0} id={`${id}-panel-security`} aria-labelledby={`${id}-tab-security`}>
        <header><h1>Security</h1><p>TLS enforcement, network IP allowlists, and credential encryption policies for this cluster.</p></header>
        <div className={styles.card}>
          {[{ title: "Require TLS for all connected databases", description: "Rejects unencrypted database connections during verification and policy execution.", status: "TLS required" }, { title: "Verify provider SSL certificates", description: "Validates CA chains against trusted root certificates before opening pooled sessions.", status: "Verification on" }].map(item => <div key={item.title} className={styles.securityRow}><label><input type="checkbox" checked disabled /><div><strong>{item.title}</strong><p>{item.description}</p></div></label><span className={`${styles.badge} ${styles.successBadge}`}>{loaded?`${item.status} · policy`:"Loading…"}</span></div>)}
          <div className={styles.securityRow}><div><strong>Credential envelope encryption</strong><p>Database credentials are encrypted before storage and excluded from browser responses.</p></div><span className={styles.badge}>AES-256-GCM · on save</span></div>
        </div>
        <div className={styles.card}><div className={styles.cardHeader}><div><h2>IP Allowlist</h2><p>Allow programmatic cluster connections from specific CIDR blocks. Account settings remain accessible.</p></div><button type="button" disabled={!loaded||busy} onClick={() => openAction("Add CIDR rule")}><Plus size={16} />Add CIDR rule</button></div><div className={styles.tableScroll} role="region" aria-label="IP allowlist rules" tabIndex={0}><table><thead><tr>{["CIDR Block", "Description", "Added / action"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{!loaded?<tr><td colSpan={3}>Loading network rules…</td></tr>:rules.length?rules.map(rule=><tr key={rule.id}><td>{rule.cidr}</td><td>{rule.description||'—'}</td><td>{new Date(rule.createdAt).toLocaleDateString()} <button type="button" disabled={busy} onClick={()=>{openAction('Remove CIDR rule');setRemoveRule(rule);}}>Remove</button></td></tr>):<tr><td colSpan={3}>No IP allowlist rules configured.</td></tr>}</tbody></table></div></div>
      </section>
      <section className={styles.section} hidden={selected !== 2} role="tabpanel" tabIndex={0} id={`${id}-panel-keys`} aria-labelledby={`${id}-tab-keys`}>
        <header><h1>API Keys</h1><p>Scoped keys for programmatic cluster orchestration and gateway access. Secrets are shown only when generated.</p></header>
        {(["development", "production"] as const).map(kind => <section className={styles.card} key={kind} aria-label={`${kind === "development" ? "Development" : "Production"} keys`}><div className={styles.cardHeader}><div><h2>{kind === "development" ? "Development" : "Production"} keys <span className={`${styles.badge} ${kind === "production" ? styles.warningBadge : ""}`}>{kind === "development" ? "DEV" : "PROD"}</span></h2><p>{kind === "development" ? "Development-labeled keys for local testing, restricted to this cluster and their selected scopes." : "Restricted keys for production services and automated orchestration pipelines."}</p></div><button className={kind === "production" ? styles.primary : undefined} type="button" onClick={()=>router.push(`/dashboard/${userId}/${clusterId}/keys/new?environment=${kind}`)}><Plus size={16} />Create {kind} key</button></div><div className={styles.tableScroll} role="region" aria-label={`${kind} API keys`} tabIndex={0}><table><thead><tr>{["Name", "Key", "Scope", "Created", "Last used"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{keysLoading?<tr><td colSpan={5}>Loading keys…</td></tr>:keys.filter(key=>key.environment===kind).length?keys.filter(key=>key.environment===kind).map(key=><tr key={key.id}><td>{key.name}</td><td><code>{key.prefix}…</code> <button type="button" disabled={busy} onClick={()=>{openAction('Revoke API key');setKeyToRevoke(key);}}>Revoke</button></td><td>{key.scopes.join(', ')}</td><td>{new Date(key.createdAt).toLocaleDateString()}</td><td>{key.lastUsedAt?new Date(key.lastUsedAt).toLocaleString():'Never'}</td></tr>):<tr><td colSpan={5}>No {kind} keys created yet.</td></tr>}</tbody></table></div></section>)}
      </section>
      <section className={styles.section} hidden={selected !== 3} role="tabpanel" tabIndex={0} id={`${id}-panel-integrations`} aria-labelledby={`${id}-tab-integrations`}>
        <header><h1>Integrations</h1><p>Supported alerting webhooks and observability adapters for this cluster.</p></header>
        <section className={styles.adapters} aria-labelledby={`${id}-adapters`}><h2 id={`${id}-adapters`}>Available adapters</h2><div className={styles.integrations}>{integrations.map(item => <article className={styles.actionCard} key={item.name}><div><h3>{item.name}</h3><p>{item.description}</p><span className={styles.integrationStatus}>Not configured</span></div><button type="button" aria-label={`Configure ${item.name}`} onClick={() => preview(`Configure ${item.name}`)}>Configure</button></article>)}</div></section>
      </section>
    </div>
    <dialog className={styles.dialog} ref={dialog} aria-labelledby={`${id}-notice`} onCancel={event=>{if(busy)event.preventDefault();}} onClick={event => { if(busy)return; if (event.target === event.currentTarget) { const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.current?.close(); } }}><header><h2 id={`${id}-notice`}>{notice}</h2><button type="button" aria-label="Close preview notice" disabled={busy} onClick={() => dialog.current?.close()}><X size={18} /></button></header>{notice==='Revoke API key'?<p>Revoke {keyToRevoke?.name}? Applications using this key will lose access immediately.</p>:notice==='Add CIDR rule'?<><label>CIDR block<input autoFocus required value={cidr} onChange={event=>setCidr(event.target.value)} placeholder="203.0.113.0/24 or 2001:db8::/32"/></label><label>Description<input value={cidrDescription} maxLength={200} onChange={event=>setCidrDescription(event.target.value)}/></label><p>Rules apply to CLI registration. Settings access remains available to prevent lockout.</p></>:notice==='Delete cluster'?<><p>This permanently deletes the saved cluster configuration, policies and CLI registrations. Provider databases are not deleted.</p><label>Type {saved.name} to confirm<input autoFocus autoComplete="off" value={confirmation} onChange={event=>setConfirmation(event.target.value)}/></label></>:notice==='Remove CIDR rule'?<p>Remove {removeRule?.cidr} from the cluster allowlist?</p>:notice==='Pause cluster'||notice==='Resume cluster'?<p>{notice==='Pause cluster'?'Pause new programmatic connections to this cluster?':'Resume programmatic connections to this cluster?'}</p>:<p>This adapter requires a separate integration backend. No API keys or integrations have been changed.</p>}{status&&<p role="alert">{status}</p>}<footer><button disabled={busy} type="button" onClick={() => dialog.current?.close()}>Cancel</button>{['Revoke API key','Add CIDR rule','Remove CIDR rule','Delete cluster','Pause cluster','Resume cluster'].includes(notice)&&<button type="button" className={styles.primary} disabled={busy||(notice==='Delete cluster'&&confirmation!==saved.name)||(notice==='Add CIDR rule'&&!cidr.trim())} onClick={()=>void action(confirmAction)}>{busy?'Saving…':'Confirm'}</button>}</footer></dialog>
  </div>;
}
