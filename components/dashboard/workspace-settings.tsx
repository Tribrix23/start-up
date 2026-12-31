"use client";
import { dashboardFetch, reconnected } from "@/lib/dashboard/dashboard-fetch";
import keyLayout from './cluster-key-layout.module.css';


import { useCallback, useEffect, useId, useRef, useState } from "react";
import {useRouter,useSearchParams} from "next/navigation";
import {useDashboard} from "./dashboard-shell";
import {workspacePath,clusterPath} from "@/lib/dashboard/cluster-config";
import { Check, Plus, X } from "@phosphor-icons/react";
import styles from "./workspace-settings.module.css";
import motion from "./navigation-motion.module.css";
import NavigationIcon from "./navigation-icon";
import InfrastructurePanel, {type Infrastructure, type InfrastructureChange} from "./infrastructure-panel";

const sections = [
  { id: "general", label: "General" },
  { id: "infrastructure", label: "Infrastructure" },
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
  const option = query.get('option') ?? query.get('section');
  const selected = Math.max(0,sections.findIndex(section => section.id === option));
  function setSelected(index:number) {
    const url = new URL(window.location.href);
    url.searchParams.set('', 'settings');
    url.searchParams.set('option', sections[index].id);
    url.searchParams.delete('section');
    window.history.pushState(null, '', url.pathname + url.search + url.hash);
  }
  const [saved, setSaved] = useState({ name, description: "" });
  const [draft, setDraft] = useState(saved);
  const [status, setStatus] = useState("");
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "manual">("idle");
  const copyTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(copyTimer.current), []);
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  type Rule={id:string;cidr:string;description:string;createdAt:string};
  const [loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[createdAt,setCreatedAt]=useState(''),[clusterState,setClusterState]=useState(''),[rules,setRules]=useState<Rule[]>([]),[cidr,setCidr]=useState(''),[cidrDescription,setCidrDescription]=useState(''),[confirmation,setConfirmation]=useState(''),[removeRule,setRemoveRule]=useState<Rule|null>(null);
  const api=useCallback(async(action:string,method='GET',body?:unknown,targetCluster=clusterId)=>{const response=await dashboardFetch(`/api/clusters/${encodeURIComponent(targetCluster)}${action}`,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(15000)});const data=await response.json();if(!response.ok)throw new Error(data.error??'Could not update cluster.');return data;},[clusterId]);
  type ClusterKey={id:string;name:string;environment:string;prefix:string;scopes:string[];createdAt:string;expiresAt:string|null;lastUsedAt:string|null};
  const [keys,setKeys]=useState<ClusterKey[]>([]),[keysLoading,setKeysLoading]=useState(true),[keyToRevoke,setKeyToRevoke]=useState<ClusterKey|null>(null);
  useEffect(()=>{if(selected!==3)return;let active=true;api('/keys').then(data=>{if(active)setKeys(data.keys);}).catch(error=>{if(active)setStatus(error.message);}).finally(()=>{if(active)setKeysLoading(false);});return()=>{active=false;};},[api,selected]);
  type Security={requireTls:boolean;verifyCertificates:boolean;encryptionReady:boolean};
  const [infrastructure,setInfrastructure]=useState<Infrastructure|null>(null);
  const [security,setSecurity]=useState<Security|null>(null);
  const [loadError,setLoadError]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const applyPolicy=useCallback((data:{status:string;security:Security;rules:Rule[];infrastructure:Infrastructure})=>{setInfrastructure(data.infrastructure ?? null);setClusterState(data.status);setRules(data.rules);setSecurity(data.security);},[]);
  useEffect(() => {
    if (!loadError || loaded) return;
    function resume() { setLoadError(false); setStatus(""); setAttempt(value => value + 1); }
    window.addEventListener(reconnected, resume);
    return () => window.removeEventListener(reconnected, resume);
  }, [loadError, loaded]);
  async function refresh(){const data=await api('/settings');applyPolicy(data);if(!data.infrastructure)throw new Error('Infrastructure data is unavailable. The settings service needs an update.');}
  useEffect(()=>{let active=true;api('/settings').then(data=>{if(!active)return;const general={name:data.name,description:data.description};setSaved(general);setDraft(general);setCreatedAt(data.createdAt);applyPolicy(data);setLoaded(true);if(!data.infrastructure)setStatus('Infrastructure data is unavailable. The settings service needs an update.');}).catch(error=>{if(active){setLoadError(true);setStatus(error.message);}});return()=>{active=false;};},[api,applyPolicy,attempt]);
  async function saveInfrastructure(changes:InfrastructureChange[]) {
    setBusy(true);setStatus('');
    try {for(const change of changes){
      if(change.storage){const {clusterId:targetCluster,...storage}=change.storage;if(targetCluster&&targetCluster!==clusterId)throw new Error('Storage changes must belong to the selected cluster.');await api('/settings','PATCH',{storage});}
      else await api('/settings','PATCH',change);
    }await refresh();}
    catch(error){await refresh().catch(()=>{});throw error;}
    finally {setBusy(false);}
  }
  async function action(work:()=>Promise<void>){if(busy)return;setBusy(true);setStatus('');try{await work();}catch(error){setStatus((error as Error).message);}finally{setBusy(false);}}
  async function save(){const result=await api('/settings','PATCH',draft);const persisted={name:result.name,description:result.description};setSaved(persisted);setDraft(persisted);updateCluster(clusterId,{name:result.name});setStatus('Cluster settings saved.');if(result.name!==name){router.replace(workspacePath(userId,clusterId,'settings')+'&option='+sections[selected].id);router.refresh();}}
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
  async function copyId(field: HTMLButtonElement) {
    try {
      await navigator.clipboard.writeText(clusterId);
      if (!field.isConnected) return;
      window.clearTimeout(copyTimer.current);
      setCopyStatus("copied");
      copyTimer.current = window.setTimeout(() => setCopyStatus("idle"), 1600);
    } catch {
      if (!field.isConnected) return;
      window.clearTimeout(copyTimer.current);
      setCopyStatus("manual");
      const value = field.querySelector("code");
      const selection = window.getSelection();
      if (value && selection) {
        const range = document.createRange();
        range.selectNodeContents(value);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      copyTimer.current = window.setTimeout(() => setCopyStatus("idle"), 5000);
    }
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
    <div className={styles.content}>{loadError&&<button type="button" onClick={()=>{setLoadError(false);setStatus("");setAttempt(n=>n+1);}}>Retry loading settings</button>}{selected!==0&&status&&<p className={styles.feedback} role="status">{status}</p>}
      <section className={styles.section} hidden={selected !== 0} role="tabpanel" tabIndex={0} id={`${id}-panel-general`} aria-labelledby={`${id}-tab-general`}>
        <header><h1>General Settings</h1><p>Manage the cluster name, description and gateway access.</p></header>
        <form className={styles.card} onSubmit={event => { event.preventDefault(); void action(save); }}>
          <div className={styles.row}><div><label htmlFor="settings-name">Cluster name</label><p>Displayed across your cluster directory and switcher.</p></div><input id="settings-name" disabled={!loaded||busy} required minLength={2} maxLength={63} pattern="[a-zA-Z0-9][a-zA-Z0-9 _\-]{1,62}" value={draft.name} onChange={event => { setDraft({ ...draft, name: event.target.value }); setStatus(""); }} /></div>
          <div className={styles.row}>
            <div>
              <strong>Cluster ID</strong>
              <p role="status">{copyStatus === "manual" ? "Clipboard unavailable. Copy the selected ID manually." : "Click to copy this ID for API routes and SDKs."}</p>
            </div>
            <div className={styles.idField} data-copied={copyStatus === "copied"}>
              <button type="button" id="settings-cluster-id" aria-label={"Copy cluster ID " + clusterId}
                onClick={event => copyId(event.currentTarget)}>
                <code>{clusterId}</code>
              </button>
              <span role="status" className={styles.copyFeedback}>
                {copyStatus === "copied" && <><Check size={16} weight="bold" aria-hidden="true" />Copied</>}
              </span>
            </div>
          </div>
          <div className={styles.row}><div><label htmlFor="settings-description">Description</label><p>What this cluster is used for.</p></div><textarea id="settings-description" disabled={!loaded||busy} rows={2} maxLength={1000} placeholder="e.g. Production orders and inventory" value={draft.description} onChange={event => { setDraft({ ...draft, description: event.target.value }); setStatus(""); }} /></div>


          <div className={styles.row}><div><strong>Created</strong><p>When this cluster was created.</p></div><span className={styles.mono}>{createdAt?new Date(createdAt).toLocaleString():"Loading…"}</span></div>
          <footer><span>{loaded?"Changes apply to this cluster":"Loading cluster settings…"}</span><div><button type="button" onClick={() => { setDraft(saved); setStatus("Unsaved changes discarded."); }}>Cancel</button><button className={styles.primary} disabled={!loaded||busy||(saved.name===draft.name&&saved.description===draft.description)} type="submit">Save changes</button></div></footer>
          {status && <p className={styles.feedback} role="status">{status}</p>}
        </form>
        <div className={styles.actionCard}><div><h2>{clusterState==='paused'?'Gateway paused':'Pause gateway access'}</h2><p>Pausing blocks new gateway requests and database operations. Connected databases and existing background jobs keep running.</p></div><button type="button" disabled={!loaded||busy} onClick={()=>openAction(clusterState==='paused'?'Resume cluster':'Pause cluster')}>{clusterState==='paused'?'Resume cluster':'Pause cluster'}</button></div>
        <div className={`${styles.actionCard} ${styles.danger}`}><div><h2>Delete cluster configuration</h2><p>Removes this Pollybase cluster boundary and its policies. Externally hosted databases are not deleted.</p></div><button type="button" disabled={!loaded||busy} onClick={() => openAction("Delete cluster")}>Delete cluster</button></div>
      </section>
      <section className={styles.section} hidden={selected !== 1} role="tabpanel" tabIndex={0} id={`${id}-panel-infrastructure`} aria-labelledby={`${id}-tab-infrastructure`}>
        <InfrastructurePanel clusterId={clusterId} data={infrastructure} loading={!loaded && !loadError} busy={busy}
          access={clusterState} topologyHref={workspacePath(userId,clusterId,'topology')} databasesHref={workspacePath(userId,clusterId,'databases')} onSave={saveInfrastructure} />
      </section>
      <section className={styles.section} hidden={selected !== 2} role="tabpanel" tabIndex={0} id={`${id}-panel-security`} aria-labelledby={`${id}-tab-security`}>
        <header><h1>Security</h1><p>TLS enforcement, network IP allowlists, and credential encryption policies for this cluster.</p></header>
        <div className={styles.card}>
          {[
            {title:"Database TLS",description:"External database connections require TLS.",enabled:security?.requireTls,label:"Required"},
            {title:"Certificate verification",description:"Pollybase checks the provider’s certificate chain and hostname.",enabled:security?.verifyCertificates,label:"Required"},
            {title:"Credential encryption",description:"Pollybase encrypts database credentials before saving them. A missing key prevents new connections from being saved.",enabled:security?.encryptionReady,label:"AES-256-GCM"}
          ].map(item=><div key={item.title} className={styles.securityRow}><div><strong>{item.title}</strong><p>{item.description}</p></div><span className={styles.badge+" "+(item.enabled?styles.successBadge:styles.warningBadge)}>{!security&&!loadError?"Loading…":item.enabled?item.label:"Unavailable"}</span></div>)}
        </div>
        <div className={styles.card}><div className={styles.cardHeader}><div><h2>IP Allowlist</h2><p>{rules.length?"Only listed networks can access the gateway and database operations.":"Authenticated requests can come from any network."} You can always manage these rules in Settings.</p></div><button type="button" disabled={!loaded||busy} onClick={() => openAction("Add CIDR rule")}><Plus size={16} />Add CIDR rule</button></div><div className={styles.tableScroll} role="region" aria-label="IP allowlist rules" tabIndex={0}><table><thead><tr>{["CIDR Block", "Description", "Added / action"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{!loaded?<tr><td colSpan={3}>{loadError?"Network rules unavailable":"Loading network rules…"}</td></tr>:rules.length?rules.map(rule=><tr key={rule.id}><td>{rule.cidr}</td><td>{rule.description||'—'}</td><td>{new Date(rule.createdAt).toLocaleDateString()} <button type="button" disabled={busy} onClick={()=>{openAction('Remove CIDR rule');setRemoveRule(rule);}}>Remove</button></td></tr>):<tr><td colSpan={3}>No IP allowlist rules configured.</td></tr>}</tbody></table></div></div>
      </section>
      <section className={styles.section} hidden={selected !== 3} role="tabpanel" tabIndex={0} id={`${id}-panel-keys`} aria-labelledby={`${id}-tab-keys`}>
        <header><h1>API Keys</h1><p>Scoped keys for programmatic cluster orchestration and gateway access. Secrets are shown only when generated.</p></header>
        {(["development", "production"] as const).map(kind => <section className={styles.card} key={kind} aria-label={`${kind === "development" ? "Development" : "Production"} keys`}><div className={styles.cardHeader}><div><h2>{kind === "development" ? "Development" : "Production"} keys <span className={`${styles.badge} ${kind === "production" ? styles.warningBadge : ""}`}>{kind === "development" ? "DEV" : "PROD"}</span></h2><p>{kind === "development" ? "Test against real data for 1–90 days. Read and write scopes only." : "Server access for 30 days, 90 days, a year or indefinitely. Optional cluster orchestration. Creating or revoking a production key requires MFA verified in the last five minutes. Completing MFA setup counts."}</p></div><button className={kind === "production" ? styles.primary : undefined} type="button" onClick={()=>router.push(`/dashboard/${userId}/${clusterId}/keys/new?environment=${kind}`)}><Plus size={16} />Create {kind} key</button></div><div className={styles.tableScroll+" "+keyLayout.keyTable} role="region" aria-label={`${kind} API keys`} tabIndex={0}><table><thead><tr>{["Name", "Key", "Scope", "Created", "Expires", "Last used", "Actions"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{keysLoading?<tr><td colSpan={7}>Loading keys…</td></tr>:keys.filter(key=>key.environment===kind).length?keys.filter(key=>key.environment===kind).map(key=><tr key={key.id}><td><strong className={keyLayout.keyName}>{key.name}</strong></td><td><code className={keyLayout.prefix}>{key.prefix}…</code></td><td>{key.scopes.filter(scope=>kind==='production'||scope!=='cluster:orchestrate').map(scope=><span className={keyLayout.scopeBadge} key={scope}>{scope}</span>)}</td><td>{new Date(key.createdAt).toLocaleDateString()}</td><td>{key.expiresAt?new Date(key.expiresAt).toLocaleDateString():'Never'}</td><td>{key.lastUsedAt?new Date(key.lastUsedAt).toLocaleString():'Never'}</td><td><button className={keyLayout.revoke} type="button" disabled={busy} onClick={()=>{openAction('Revoke API key');setKeyToRevoke(key);}}>Revoke</button></td></tr>):<tr><td colSpan={7}>No {kind} keys created yet.</td></tr>}</tbody></table></div></section>)}
      </section>
      <section className={styles.section} hidden={selected !== 4} role="tabpanel" tabIndex={0} id={`${id}-panel-integrations`} aria-labelledby={`${id}-tab-integrations`}>
        <header><h1>Integrations</h1><p>Supported alerting webhooks and observability adapters for this cluster.</p></header>
        <section className={styles.adapters} aria-labelledby={`${id}-adapters`}><h2 id={`${id}-adapters`}>Available adapters</h2><div className={styles.integrations}>{integrations.map(item => <article className={styles.actionCard} key={item.name}><div><h3>{item.name}</h3><p>{item.description}</p><span className={styles.integrationStatus}>Not configured</span></div><button type="button" aria-label={`Configure ${item.name}`} onClick={() => preview(`Configure ${item.name}`)}>Configure</button></article>)}</div></section>
      </section>
    </div>
    <dialog className={styles.dialog} ref={dialog} aria-labelledby={`${id}-notice`} onCancel={event=>{if(busy)event.preventDefault();}} onClick={event => { if(busy)return; if (event.target === event.currentTarget) { const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.current?.close(); } }}><header><h2 id={`${id}-notice`}>{notice}</h2><button type="button" aria-label="Close preview notice" disabled={busy} onClick={() => dialog.current?.close()}><X size={18} /></button></header>{notice==='Revoke API key'?<p>Revoke {keyToRevoke?.name}? Applications using this key will lose access immediately.</p>:notice==='Add CIDR rule'?<><label>CIDR block<input autoFocus required value={cidr} onChange={event=>setCidr(event.target.value)} placeholder="203.0.113.0/24 or 2001:db8::/32"/></label><label>Description<input value={cidrDescription} maxLength={200} onChange={event=>setCidrDescription(event.target.value)}/></label><p>Adding the first rule blocks unlisted addresses, including clients whose address cannot be verified. Your dashboard settings remain accessible.</p></>:notice==='Delete cluster'?<><p>This permanently deletes the saved cluster configuration, policies and CLI registrations. Provider databases are not deleted.</p><label>Type {saved.name} to confirm<input autoFocus autoComplete="off" value={confirmation} onChange={event=>setConfirmation(event.target.value)}/></label></>:notice==='Remove CIDR rule'?<p>Remove {removeRule?.cidr} from the cluster allowlist? {rules.length===1&&"Removing the last rule allows authenticated requests from any network."}</p>:notice==='Pause cluster'||notice==='Resume cluster'?<p>{notice==='Pause cluster'?'Pause new programmatic connections to this cluster?':'Resume programmatic connections to this cluster?'}</p>:<p>This adapter requires a separate integration backend. No API keys or integrations have been changed.</p>}{status&&<p role="alert">{status}</p>}<footer><button disabled={busy} type="button" onClick={() => dialog.current?.close()}>Cancel</button>{['Revoke API key','Add CIDR rule','Remove CIDR rule','Delete cluster','Pause cluster','Resume cluster'].includes(notice)&&<button type="button" className={styles.primary} disabled={busy||(notice==='Delete cluster'&&confirmation!==saved.name)||(notice==='Add CIDR rule'&&!cidr.trim())} onClick={()=>void action(confirmAction)}>{busy?'Saving…':'Confirm'}</button>}</footer></dialog>
  </div>;
}
