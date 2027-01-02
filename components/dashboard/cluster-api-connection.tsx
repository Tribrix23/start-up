"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";

import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import Link from "./workspace-link";
import { ArrowRight, CaretDown, Check, Copy, Key, LinkSimple, TerminalWindow } from "@phosphor-icons/react";
import styles from "./cluster-api-connection.module.css";



export default function ClusterApiConnection({ children, clusterId, keysHref, policiesHref }: { children: ReactNode; clusterId: string; keysHref: string; policiesHref: string }) {

  const [savedEndpoint,setSavedEndpoint] = useState({clusterId:'',url:'',sqlURL:''});
  const sqlURL = savedEndpoint.clusterId === clusterId ? savedEndpoint.sqlURL : '';
  const [error, setError] = useState("");
  const endpoint = savedEndpoint.clusterId === clusterId ? savedEndpoint.url : '';
  useEffect(()=>{
    const controller=new AbortController();
    dashboardFetch('/api/clusters/'+encodeURIComponent(clusterId)+'/endpoint',{cache:'no-store',signal:controller.signal}).then(async response=>{
      if(!response.ok)throw new Error('Could not load the cluster endpoint.');
      const result=await response.json();setSavedEndpoint({clusterId,url:result.endpoint,sqlURL:result.sqlURL ?? ''});setError('');
    }).catch(error=>{if(error.name!=='AbortError')setError(error.message);});
    return()=>controller.abort();
  },[clusterId]);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState("");
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    // Wrapped cluster names can push the panel's last action behind the dock.
    if (window.matchMedia("(max-width: 760px)").matches) {
      document.getElementById(id)?.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
    const dismiss = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open, id]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  async function copy(label: string, value: string) {
    if(!endpoint)return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setError("");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(""), 2000);
    } catch {
      setCopied("");
      setError("Clipboard unavailable. Select the API URL to copy it.");
    }
  }

  const request = `curl "${endpoint}" -H "Authorization: Bearer YOUR_CLUSTER_KEY"`;
  const options = [
    ...(sqlURL ? [{ label: "PostgreSQL URL", detail: "Use your cluster API key as the password", value: sqlURL, Icon: TerminalWindow }] : []),
    { label: "API URL", detail: endpoint, value: endpoint, Icon: LinkSimple },
    { label: "SQL request", detail: "POST to the cluster URL with your API key", value: `curl "${endpoint}" -H "Authorization: Bearer YOUR_CLUSTER_KEY" -H "Content-Type: application/json" --data '{"databaseId":"DATABASE_UUID","sql":"SELECT * FROM public.orders LIMIT 25"}'`, Icon: TerminalWindow },
    { label: "Cluster ID", detail: clusterId, value: clusterId, Icon: Copy },
    { label: "cURL request", detail: "Discover the authenticated cluster API", value: request, Icon: TerminalWindow },
  ];

  return <div ref={container} className={styles.connection}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => { if (event.key === "Escape" && open) { event.preventDefault(); setOpen(false); trigger.current?.focus(); } }}>
    <div className={styles.endpoint}>
      {children}
      <div className={styles.anchor}>
      <button ref={trigger} type="button" className={styles.trigger} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        Connect <CaretDown size={12} className={open ? styles.rotated : ""} aria-hidden="true" />
      </button>
    <div id={id} className={`${styles.dropdown} ${open ? styles.open : ""}`} inert={!open} aria-hidden={!open}>
      <div className={styles.heading}><strong>Connect to Pollybase</strong><span>Query registered databases and route collection data.</span></div>
      <div className={styles.options}>
        {options.map(({ label, detail, value, Icon }) => <button key={label} type="button" className={styles.option} onClick={() => void copy(label, value)} disabled={!endpoint} aria-label={`Copy ${label}`}>
          <Icon size={16} aria-hidden="true" /><span><strong>{label}</strong><small title={detail}>{detail}</small></span>
          {copied === label ? <Check size={14} className={styles.copied} aria-hidden="true" /> : <Copy size={14} className={styles.copyIcon} aria-hidden="true" />}
        </button>)}
        <Link href={keysHref} className={styles.option} onClick={() => setOpen(false)}><Key size={16} aria-hidden="true" /><span><strong>API keys</strong><small>Create or manage a cluster key</small></span><ArrowRight size={14} aria-hidden="true" /></Link>
      </div>
      <div className={styles.footer}><p>Send POST requests directly to this URL with databaseId and sql. Your cluster key controls access.</p><Link href={policiesHref} onClick={() => setOpen(false)}>Manage routing policies <ArrowRight size={13} aria-hidden="true" /></Link></div>
    </div>
      </div>
    </div>
    <div className={styles.address}>
      <code title={endpoint}>{endpoint || "Loading endpoint…"}</code>
      <button type="button" aria-label="Copy cluster endpoint" data-success={copied==="Endpoint"} disabled={!endpoint} onClick={()=>void copy("Endpoint",endpoint)}>
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 16V4H16"/>
          <path d="M8 8L8 20L20 20L20 8L8 8"/>
        </svg>
        <Check aria-hidden="true" size={17} weight="bold"/>
        <span aria-hidden="true">Copied</span>
      </button>
    </div>
    <span className={error ? styles.error : styles.srOnly} role="status">{error || (copied ? `${copied} copied` : "")}</span>
  </div>;
}
