"use client";

import Link from "next/link";
import ConnectionIcon from "./connection-icon";
import { DatabaseHealthTable } from "./connected-overview";
import styles from "./workspace-databases.module.css";

const adapters = [
  ["AWS RDS", "PostgreSQL 14–16 · TLS & IAM"],
  ["Neon", "Serverless Postgres · Pooled"],
  ["Supabase", "Postgres · Direct & Supavisor"],
  ["MongoDB Atlas", "SRV URI · Replica sets"],
];

export default function WorkspaceDatabases({ connected, connectHref }: { connected: boolean; connectHref: string }) {
  const connect = <><ConnectionIcon />Connect database</>;

  return <>
    <section className={styles.header}>
      <div><div className={styles.title}><h1>Databases</h1><span>{connected ? 4 : 0} connected</span></div><p>Connect, inspect, test, and manage independently hosted database instances in this cluster.</p></div>
      <Link className={styles.primary} href={connectHref}>{connect}</Link>
    </section>
    {connected ? <DatabaseHealthTable /> : <section className={styles.empty}>
      <span className={styles.icon}><ConnectionIcon /></span>
      <div><h2>No databases connected yet</h2><p>Add an external PostgreSQL, Neon, Supabase, or MongoDB Atlas instance via connection string or host credentials. Database changes require explicit policy approval.</p></div>
      <Link className={styles.primary} href={connectHref}>{connect}</Link>
    </section>}
    <section className={styles.adapters}><h2>Supported provider adapters</h2><div>{adapters.map(([name, detail]) => <article key={name}><h3>{name}</h3><p>{detail}</p></article>)}</div></section>

  </>;
}

