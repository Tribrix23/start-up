"use client";

import { useRef, useState } from "react";
import { X } from "@phosphor-icons/react";
import ConnectionIcon from "./connection-icon";
import { DatabaseHealthTable } from "./connected-overview";
import styles from "./workspace-databases.module.css";

const adapters = [
  ["AWS RDS", "PostgreSQL 14–16 · TLS & IAM"],
  ["Neon", "Serverless Postgres · Pooled"],
  ["Supabase", "Postgres · Direct & Supavisor"],
  ["MongoDB Atlas", "SRV URI · Replica sets"],
];

export default function WorkspaceDatabases({ connected }: { connected: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [message, setMessage] = useState("");
  const open = () => { setMessage(""); dialog.current?.showModal(); };
  const unavailable = () => {
    if (form.current?.reportValidity()) setMessage("This preview has no connection service. No credentials have been sent or saved.");
  };
  const connect = <><ConnectionIcon />Connect database</>;

  return <>
    <section className={styles.header}>
      <div><div className={styles.title}><h1>Databases</h1><span>{connected ? 4 : 0} connected</span></div><p>Connect, inspect, test, and manage independently hosted database instances in this cluster.</p></div>
      <button className={styles.primary} type="button" onClick={open}>{connect}</button>
    </section>
    {connected ? <DatabaseHealthTable /> : <section className={styles.empty}>
      <span className={styles.icon}><ConnectionIcon /></span>
      <div><h2>No databases connected yet</h2><p>Add an external PostgreSQL, Neon, Supabase, or MongoDB Atlas instance via connection string or host credentials. Database changes require explicit policy approval.</p></div>
      <button className={styles.primary} type="button" onClick={open}>{connect}</button>
    </section>}
    <section className={styles.adapters}><h2>Supported provider adapters</h2><div>{adapters.map(([name, detail]) => <article key={name}><h3>{name}</h3><p>{detail}</p></article>)}</div></section>
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="connect-database-title" onClose={() => { form.current?.reset(); setMessage(""); }} onClick={event => { if (event.target === event.currentTarget) { const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.current?.close(); } }}>
      <header><h2 id="connect-database-title">Connect database</h2><button type="button" aria-label="Close modal" onClick={() => dialog.current?.close()}><X size={18} /></button></header>
      <form ref={form} onSubmit={event => { event.preventDefault(); unavailable(); }}>
        <div className={styles.fields}>
          <label htmlFor="db-provider">Provider adapter</label><select id="db-provider" name="provider"><option>PostgreSQL (AWS RDS / Generic)</option><option>Neon (Serverless PostgreSQL)</option><option>Supabase (PostgreSQL)</option><option>MongoDB Atlas</option></select>
          <label htmlFor="db-name">Display name</label><input id="db-name" name="name" required maxLength={63} autoComplete="off" placeholder="e.g. orders-primary-us-east" />
          <label htmlFor="db-uri">Connection string</label><input id="db-uri" name="uri" type="password" required maxLength={4096} autoComplete="off" spellCheck={false} placeholder="postgresql://user:password@host:5432/dbname?sslmode=require" />
          <p>Preview only. Credentials are not transmitted or stored.</p>
          <label className={styles.checkbox}><input type="checkbox" defaultChecked name="tls" />Enforce TLS / SSL verification</label>
          {message && <p role="status" className={styles.notice}>{message}</p>}
        </div>
        <footer><button type="button" onClick={unavailable}>Test connection</button><div><button type="button" onClick={() => dialog.current?.close()}>Cancel</button><button type="submit" className={styles.primary}>Save database</button></div></footer>
      </form>
    </dialog>
  </>;
}
