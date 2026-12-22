"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, CaretDown, Check, Copy, Key, LinkSimple, TerminalWindow } from "@phosphor-icons/react";
import styles from "./cluster-api-connection.module.css";

const subscribe = () => () => {};
const browserOrigin = () => window.location.origin;
const serverOrigin = () => "";

export default function ClusterApiConnection({ clusterId, keysHref, policiesHref }: { clusterId: string; keysHref: string; policiesHref: string }) {
  const origin = useSyncExternalStore(subscribe, browserOrigin, serverOrigin);
  const endpoint = `${origin}/api/clusters/${encodeURIComponent(clusterId)}/sharding`;
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setError("");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(""), 2000);
    } catch {
      setError("Clipboard unavailable. Select the API URL to copy it.");
    }
  }

  const request = `curl "${endpoint}" -H "Authorization: Bearer YOUR_CLUSTER_KEY"`;
  const options = [
    { label: "API URL", detail: endpoint, value: endpoint, Icon: LinkSimple },
    { label: "Cluster ID", detail: clusterId, value: clusterId, Icon: Copy },
    { label: "cURL request", detail: "List collections with your cluster API key", value: request, Icon: TerminalWindow },
  ];

  return <div ref={container} className={styles.connection}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => { if (event.key === "Escape" && open) { event.preventDefault(); setOpen(false); trigger.current?.focus(); } }}>
    <div className={styles.endpoint}>
      <code title={endpoint}>{endpoint}</code>
      <div className={styles.anchor}>
      <button ref={trigger} type="button" className={styles.trigger} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        Connect <CaretDown size={12} className={open ? styles.rotated : ""} aria-hidden="true" />
      </button>
    <div id={id} className={`${styles.dropdown} ${open ? styles.open : ""}`} inert={!open} aria-hidden={!open}>
      <div className={styles.heading}><strong>Connect to Pollybase</strong><span>Use your cluster API to route data.</span></div>
      <div className={styles.options}>
        {options.map(({ label, detail, value, Icon }) => <button key={label} type="button" className={styles.option} onClick={() => void copy(label, value)} aria-label={`Copy ${label}`}>
          <Icon size={16} aria-hidden="true" /><span><strong>{label}</strong><small title={detail}>{detail}</small></span>
          {copied === label ? <Check size={14} className={styles.copied} aria-hidden="true" /> : <Copy size={14} className={styles.copyIcon} aria-hidden="true" />}
        </button>)}
        <Link href={keysHref} className={styles.option} onClick={() => setOpen(false)}><Key size={16} aria-hidden="true" /><span><strong>API keys</strong><small>Create or manage a cluster key</small></span><ArrowRight size={14} aria-hidden="true" /></Link>
      </div>
      <div className={styles.footer}><p>Replace YOUR_CLUSTER_KEY with your API key. Set up a collection to read and write sharded records.</p><Link href={policiesHref} onClick={() => setOpen(false)}>Set up API sharding <ArrowRight size={13} aria-hidden="true" /></Link></div>
    </div>
      </div>
    </div>
    <span className={error ? styles.error : styles.srOnly} role="status">{error || (copied ? `${copied} copied` : "")}</span>
  </div>;
}
