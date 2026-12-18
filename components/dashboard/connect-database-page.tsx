"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Info, Network } from "@phosphor-icons/react";
import styles from "./connect-database-page.module.css";

const adapters = [
  { id: "postgres", name: "PostgreSQL / AWS RDS", detail: "Postgres 14–16 · TLS & IAM", placeholder: "postgresql://user:password@rds-host:5432/dbname?sslmode=require" },
  { id: "neon", name: "Neon", detail: "Serverless Postgres · Pooled", placeholder: "postgresql://user:password@ep-cool-rain.us-east-2.aws.neon.tech/neondb?sslmode=require" },
  { id: "supabase", name: "Supabase", detail: "Postgres · Direct & Supavisor", placeholder: "postgresql://postgres:password@db.projectref.supabase.co:5432/postgres?sslmode=require" },
  { id: "mongo", name: "MongoDB Atlas", detail: "SRV URI · Replica sets", placeholder: "mongodb+srv://user:password@cluster0.mongodb.net/dbname?retryWrites=true&w=majority" },
] as const;

export default function ConnectDatabasePage({ name, databasesHref }: { name: string; databasesHref: string }) {
  const [adapter, setAdapter] = useState(0);
  const [mode, setMode] = useState(0);
  const [status, setStatus] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const uri = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  function selectAdapter(index: number) {
    setAdapter(index); setStatus("");
    if (uri.current) { uri.current.value = ""; uri.current.setCustomValidity(""); }
    if (password.current) password.current.value = "";
  }
  function check(action: "test" | "save") {
    if (!form.current?.reportValidity()) return;
    if (mode === 0 && uri.current) {
      try {
        const parsed = new URL(uri.current.value);
        const allowed = adapter === 3 ? ["mongodb:", "mongodb+srv:"] : ["postgres:", "postgresql:"];
        if (!allowed.includes(parsed.protocol) || !parsed.hostname || /[\r\n\0]/.test(uri.current.value)) throw new Error("invalid");
      } catch {
        uri.current.setCustomValidity(adapter === 3 ? "Enter a MongoDB connection URI with a valid host." : "Enter a PostgreSQL connection URI with a valid host.");
        uri.current.reportValidity(); return;
      }
    }
    setStatus(action === "test" ? "Connection details are ready for testing. This preview has no connection service, so network reachability and permissions have not been verified. No credentials were sent or saved." : "Saving requires a connected backend. No database was registered and no credentials were sent or saved.");
  }
  return <div className={styles.page}>
    <header><Link className={styles.back} href={databasesHref}><ArrowLeft size={16} />Back to Databases</Link><h1>Connect database</h1><p>Register an independently hosted database instance with <code>{name}</code>. This UI preview does not transmit or store credentials.</p></header>
    <form ref={form} onChange={() => setStatus("")} onSubmit={event => { event.preventDefault(); check("save"); }}>
      <fieldset className={styles.providers}><legend>1. Provider adapter</legend><div>{adapters.map((item, index) => <label className={styles.adapter} key={item.id}><input type="radio" name="adapter" value={item.id} checked={adapter === index} onChange={() => selectAdapter(index)} /><strong>{item.name}</strong><span>{item.detail}</span></label>)}</div></fieldset>
      <section className={styles.details} aria-labelledby={`${id}-details`}>
        <div className={styles.fields}>
          <h2 id={`${id}-details`}>2. Connection details</h2>
          <div className={styles.identity}><label>Display name<input name="name" required maxLength={63} placeholder="e.g. orders-primary-us-east" autoComplete="off" /></label><label>Region (optional)<input name="region" maxLength={80} placeholder="e.g. us-east-1" autoComplete="off" /></label></div>
          <div className={styles.tabs} role="tablist" aria-label="Connection input mode">{["Connection string", "Host & credentials"].map((label, index) => <button key={label} type="button" role="tab" aria-selected={mode === index} tabIndex={mode === index ? 0 : -1} id={`${id}-tab-${index}`} aria-controls={`${id}-mode-${index}`} ref={node => { tabs.current[index] = node; }} onClick={() => { setMode(index); setStatus(""); }} onKeyDown={event => {
            let next = index;
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") next = 1 - index;
            else if (event.key === "Home") next = 0;
            else if (event.key === "End") next = 1;
            else return;
            event.preventDefault(); setMode(next); setStatus(""); tabs.current[next]?.focus();
          }}>{label}</button>)}</div>
          <fieldset className={styles.mode} role="tabpanel" id={`${id}-mode-0`} aria-labelledby={`${id}-tab-0`} disabled={mode !== 0} hidden={mode !== 0}>
            <label>Connection URI<input ref={uri} name="uri" type="password" required maxLength={4096} autoComplete="off" spellCheck={false} placeholder={adapters[adapter].placeholder} onInput={event => event.currentTarget.setCustomValidity("")} /></label><p>Masked in this form. Never written to browser storage or application logs.</p>
          </fieldset>
          <fieldset className={`${styles.mode} ${styles.parameters}`} role="tabpanel" id={`${id}-mode-1`} aria-labelledby={`${id}-tab-1`} disabled={mode !== 1} hidden={mode !== 1}>
            <label className={styles.host}>Host<input name="host" required maxLength={253} placeholder="db.internal.example.net" autoComplete="off" spellCheck={false} /></label>
            <label className={styles.port}>Port<input key={adapter} name="port" type="number" required min={1} max={65535} defaultValue={adapter === 3 ? 27017 : 5432} /></label>
            <label>Database<input name="database" required maxLength={128} placeholder={adapter === 3 ? "dbname" : "postgres"} autoComplete="off" /></label>
            <label>Username<input name="username" required maxLength={128} placeholder="pollybase_agent" autoComplete="off" /></label>
            <label>Password<input ref={password} name="password" type="password" required maxLength={4096} placeholder="••••••••••••" autoComplete="off" /></label>
          </fieldset>
        </div>
        <div className={styles.tls}><label><input type="checkbox" defaultChecked name="tls" /><span><strong>Enforce TLS / SSL verification</strong><span>Verifies provider server certificates before establishing pooled or orchestration sessions.</span></span></label></div>
        <footer><button type="button" onClick={() => check("test")}><Network size={16} />Test connection</button><div><Link href={databasesHref}>Cancel</Link><button type="submit" className={styles.primary}>Save database</button></div></footer>
      </section>
      {status && <div role="status" className={styles.status}><Info size={18} /><div><strong>{status.startsWith("Connection") ? "Connectivity test ready" : "Connection service required"}</strong><p>{status}</p></div></div>}
    </form>
  </div>;
}
