"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";

import { useId, useRef, useState } from "react";
import Link from "./workspace-link";
import Image from "next/image";
import {regionFlagPath} from "@/lib/clusters/region-flag";
import {useRouter,useSearchParams} from "next/navigation";
import { ArrowLeft, CircleNotch, Eye, EyeSlash, Info } from "@phosphor-icons/react";
import styles from "./connect-database-page.module.css";
import ManagedDatabaseForm from "./managed-database-form";
import DatabaseProviderIcon from "./database-provider-icon";
import { rememberDatabaseNotice } from "@/lib/clusters/database-notice";
import { detectDatabaseRegion } from "@/lib/clusters/database-region";
import { databaseProviderError } from "@/lib/clusters/database-provider";

const adapters = [
  { id: "postgres", name: "PostgreSQL / AWS RDS", detail: "PostgreSQL · Verified TLS", placeholder: "postgresql://user:password@rds-host:5432/dbname?sslmode=require" },
  { id: "neon", name: "Neon", detail: "Serverless Postgres · Pooled", placeholder: "postgresql://user:password@ep-cool-rain.us-east-2.aws.neon.tech/neondb?sslmode=require" },
  { id: "supabase", name: "Supabase", detail: "Postgres · Direct & Supavisor", placeholder: "postgresql://postgres:password@db.projectref.supabase.co:5432/postgres?sslmode=require" },
  { id: "mongo", name: "MongoDB Atlas", detail: "SRV URI · Replica sets", placeholder: "mongodb+srv://user:password@cluster0.mongodb.net/dbname?retryWrites=true&w=majority" },
  { id: "pollybase", name: "Pollybase", detail: "PollyDB · Shared plan storage", placeholder: "" },
] as const;

export default function ConnectDatabasePage({ name, databasesHref,clusterId }: { name: string; databasesHref: string;clusterId:string }) {
  const router=useRouter();const [busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
  const search=useSearchParams();
  const [adapter, setAdapter] = useState(search.get("provider")==="pollybase"?4:0);
  const [mode, setMode] = useState(0);
  const [uriVisible, setUriVisible] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [status, setStatus] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const uri = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const host = useRef<HTMLInputElement>(null);
  const [detectedRegion,setDetectedRegion]=useState<string|null>(null);
  function detectRegion(value:string,inputMode:number){
    try{setDetectedRegion(detectDatabaseRegion(adapters[adapter].id,inputMode===0?new URL(value).hostname:value))}
    catch{setDetectedRegion(null)}
  }
  function syncRegion(inputMode:number){detectRegion(inputMode===0?uri.current?.value??'':host.current?.value??'',inputMode)}
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  function selectAdapter(index: number) {
    setAdapter(index); setStatus("");setDetectedRegion(null);
    if(host.current)host.current.value="";
    setUriVisible(false); setPasswordVisible(false);
    if (uri.current) { uri.current.value = ""; uri.current.setCustomValidity(""); }
    if (password.current) password.current.value = "";
  }
  async function saveDatabase() {
    if(busy)return;
    if (!form.current?.reportValidity()) return;
    if (mode === 0 && uri.current) {
      try {
        if(/[\r\n\0]/.test(uri.current.value))throw new Error("invalid");
        if(adapter===3){if(!/^mongodb(?:\+srv)?:\/\/[^/]+\/[^?]+/.test(uri.current.value))throw new Error("invalid");}
        else{const parsed=new URL(uri.current.value);if(!["postgres:","postgresql:"].includes(parsed.protocol)||!parsed.hostname)throw new Error("invalid");}
      } catch {
        uri.current.setCustomValidity("Enter a valid database URI. Percent-encode special characters in its credentials, or use Host & credentials with the original password.");
        uri.current.reportValidity(); return;
      }
    }
    const data=new FormData(form.current!);const body={name:String(data.get('name')??''),region:String(data.get('region')??''),adapter:adapters[adapter].id,mode:mode===0?'uri':'parameters',tls:data.get('tls')==='on',...(mode===0?{uri:String(data.get('uri')??'')}:{host:String(data.get('host')??''),port:Number(data.get('port')),database:String(data.get('database')??''),username:String(data.get('username')??''),password:String(data.get('password')??'')})};
    try {
      const hosts = mode === 0 && adapter === 3
        ? String(data.get('uri')).split('://')[1].split('/')[0].split('@').pop()!.split(',').map(host => new URL('https://' + host).hostname)
        : [mode === 0 ? new URL(String(data.get('uri'))).hostname : String(data.get('host') ?? '')];
      const providerError = hosts.map(host => databaseProviderError(adapters[adapter].id, host)).find(Boolean);
      if (providerError) { setFailed(true); setStatus(providerError); return; }
    } catch { setFailed(true); setStatus('Enter a valid database hostname.'); return; }
    setBusy(true);
    setFailed(false);
    setStatus("Checking authentication and TLS before saving the connection.");
    try {
      const response = await dashboardFetch(`/api/clusters/${clusterId}/databases`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not connect database.");
      if (typeof result.region === "string") setDetectedRegion(result.region || null);
      setStatus("Database verified and securely saved.");
      rememberDatabaseNotice(clusterId, "connected", body.name);
      if (uri.current) uri.current.value = "";
      if (password.current) password.current.value = "";
      router.push(databasesHref);
      router.refresh();
    } catch (error) {
      setFailed(true);
      setStatus(error instanceof Error ? error.message : "Could not connect database.");
    } finally {
      setBusy(false);
    }
  }
  return <div className={styles.page}>
    <header><Link className={styles.back} href={databasesHref}><ArrowLeft size={16} />Back to Databases</Link><h1>Connect database</h1><p>Connect an existing database or create a PollyDB partition for <code>{name}</code>.</p></header>
    <div>
      <fieldset disabled={busy} className={styles.providers}><legend>1. Database provider</legend><div>{adapters.map((item,index)=><label className={styles.adapter} key={item.id}><input type="radio" name="provider" value={item.id} checked={adapter===index} onChange={()=>selectAdapter(index)}/><span className={styles.providerLogo}><DatabaseProviderIcon adapter={item.id} size={28}/></span><strong>{item.name}</strong><span className={styles.providerDetail}>{item.detail}</span></label>)}</div></fieldset>
      {adapters[adapter].id==="pollybase"?<ManagedDatabaseForm clusterId={clusterId} databasesHref={databasesHref}/>:<form ref={form} onChange={() => setStatus("")} aria-busy={busy} onSubmit={event => { event.preventDefault(); void saveDatabase(); }}>
      <section className={styles.details} aria-labelledby={`${id}-details`}>
        <div className={styles.fields}>
          <h2 id={`${id}-details`}>2. Connection details</h2>
          <div className={styles.identity}><label>Display name<input name="name" disabled={busy} required maxLength={63} placeholder="e.g. orders-primary-us-east" autoComplete="off" /></label><div className={styles.regionField}><label htmlFor={`${id}-region`}>Region (auto-detected)</label><div className={styles.detectedRegion}><Image src={regionFlagPath(detectedRegion)} width={20} height={14} alt="" aria-hidden="true"/><input id={`${id}-region`} name="region" readOnly value={detectedRegion??''} placeholder="Not detected" autoComplete="off" aria-describedby={`${id}-region-help`}/></div><span id={`${id}-region-help`} className={styles.regionHint}>{detectedRegion?'Detected from hostname':"This endpoint doesn’t expose a region."}</span></div></div>
          <div className={styles.tabs} role="tablist" aria-label="Connection input mode">{["Connection string", "Host & credentials"].map((label, index) => <button key={label} type="button" disabled={busy} role="tab" aria-selected={mode === index} tabIndex={mode === index ? 0 : -1} id={`${id}-tab-${index}`} aria-controls={`${id}-mode-${index}`} ref={node => { tabs.current[index] = node; }} onClick={() => { setMode(index); syncRegion(index); setUriVisible(false); setPasswordVisible(false); setStatus(""); }} onKeyDown={event => {
            let next = index;
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") next = 1 - index;
            else if (event.key === "Home") next = 0;
            else if (event.key === "End") next = 1;
            else return;
            event.preventDefault(); setMode(next); syncRegion(next); setUriVisible(false); setPasswordVisible(false); setStatus(""); tabs.current[next]?.focus();
          }}>{label}</button>)}</div>
          <fieldset className={styles.mode} role="tabpanel" id={`${id}-mode-0`} aria-labelledby={`${id}-tab-0`} disabled={busy||mode !== 0} hidden={mode !== 0}>
            <label htmlFor={`${id}-uri`}>Connection URI</label>
            <div className={styles.secretField}>
              <input ref={uri} id={`${id}-uri`} name="uri" type={uriVisible ? "text" : "password"} required maxLength={4096} autoComplete="off" spellCheck={false} placeholder={adapters[adapter].placeholder} onInput={event => {event.currentTarget.setCustomValidity("");detectRegion(event.currentTarget.value,0);}} />
              <button type="button" aria-label={uriVisible ? "Hide connection URI" : "Show connection URI"} aria-pressed={uriVisible} aria-controls={`${id}-uri`} onClick={() => setUriVisible(visible => !visible)}>{uriVisible ? <EyeSlash size={18} /> : <Eye size={18} />}</button>
            </div>
          </fieldset>
          <fieldset className={`${styles.mode} ${styles.parameters}`} role="tabpanel" id={`${id}-mode-1`} aria-labelledby={`${id}-tab-1`} disabled={busy||mode !== 1} hidden={mode !== 1}>
            <label className={styles.host}>Host<input ref={host} onInput={event=>detectRegion(event.currentTarget.value,1)} name="host" required maxLength={253} placeholder="db.internal.example.net" autoComplete="off" spellCheck={false} /></label>
            <label className={styles.port}>Port<input key={adapter} name="port" type="number" required min={1} max={65535} defaultValue={adapter === 3 ? 27017 : 5432} /></label>
            <label>Database<input name="database" required maxLength={128} placeholder={adapter === 3 ? "dbname" : "postgres"} autoComplete="off" /></label>
            <label>Username<input name="username" required maxLength={128} placeholder="pollybase_agent" autoComplete="off" /></label>
            <div className={styles.passwordField}>
              <label htmlFor={`${id}-password`}>Password</label>
              <div className={styles.secretField}>
                <input ref={password} id={`${id}-password`} name="password" type={passwordVisible ? "text" : "password"} required maxLength={4096} placeholder="••••••••••••" autoComplete="off" spellCheck={false} />
                <button type="button" aria-label={passwordVisible ? "Hide password" : "Show password"} aria-pressed={passwordVisible} aria-controls={`${id}-password`} onClick={() => setPasswordVisible(visible => !visible)}>{passwordVisible ? <EyeSlash size={18} /> : <Eye size={18} />}</button>
              </div>
            </div>
          </fieldset>
        </div>
        <div className={styles.tls}><label><input type="checkbox" checked readOnly name="tls" /><span><strong>Enforce TLS / SSL verification</strong><span>Pollybase tests the connection and verifies the server certificate and hostname before saving.</span></span></label></div>
        <footer>
          <div>
            <Link href={databasesHref}>Cancel</Link>
            <button type="submit" disabled={busy} aria-busy={busy} className={styles.primary}>
              {busy && <CircleNotch size={16} weight="bold" className={styles.refreshing} aria-hidden="true" />}
              {busy ? "Verifying and saving…" : "Save database"}
            </button>
          </div>
        </footer>
      </section>
      {status && <div role={failed?"alert":"status"} className={styles.status} style={failed?{color:"#dc2626"}:undefined}><Info size={18} /><div><strong>{failed?"Connection failed":busy?"Connecting…":"Connection verified"}</strong><p>{status}</p></div></div>}
    </form>}
    </div>
  </div>;
}
