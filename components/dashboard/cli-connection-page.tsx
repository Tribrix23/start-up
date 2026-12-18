"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Copy, TerminalWindow } from "@phosphor-icons/react";
import { useDashboard } from "./dashboard-shell";
import { clusterPath } from "@/lib/dashboard/cluster-config";
import styles from "./cli-connection-page.module.css";

export default function CliConnectionPage() {
  const { userId } = useDashboard();
  const [workspace, setWorkspace] = useState("my-workspace");
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const valid = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(workspace) && workspace.length <= 63;
  const command = valid ? `pollybase init --workspace ${workspace}` : "Enter a valid workspace slug to generate a command.";

  async function copy() {
    if (!valid) return;
    try { await navigator.clipboard.writeText(command); setCopied(true); setCopyError(""); }
    catch { setCopyError("Copy isn’t available in this browser. Select and copy the command directly."); }
  }

  return <main className={styles.main}><div className={styles.content}>
    <Link href={clusterPath(userId)} className={styles.back}><ArrowLeft size={14} />Your clusters</Link>
    <header className={styles.heading}><span className={styles.icon}><TerminalWindow size={25} /></span><h1>Connect via CLI</h1><p>Prepare your workspace connection from the terminal.</p></header>
    <section className={styles.card} aria-labelledby="cli-config-title"><div className={styles.cardHeader}><h2 id="cli-config-title">Workspace connection</h2><span>CLI</span></div>
      <div className={styles.step}><span>01</span><div><h3>Choose your workspace</h3><p>Use a short, readable identifier for this workspace.</p><label htmlFor="cli-workspace">Workspace slug</label><input id="cli-workspace" value={workspace} maxLength={63} autoComplete="off" spellCheck={false} aria-invalid={!valid} aria-describedby={!valid ? "cli-workspace-error" : undefined} onChange={event => { setWorkspace(event.target.value); setCopied(false); setCopyError(""); }} />{!valid && <p id="cli-workspace-error" className={styles.error}>Use lowercase letters and numbers separated by hyphens.</p>}</div></div>
      <div className={styles.step}><span>02</span><div><h3>Run the connection command</h3><p>Use this command in a terminal with the Pollybase CLI installed.</p><div className={styles.command}><code>{command}</code><button type="button" disabled={!valid} aria-label={copied ? "Command copied" : "Copy connection command"} onClick={copy}>{copied ? <Check size={17} /> : <Copy size={17} />}</button></div><p className={styles.status} role="status">{copyError || (copied ? "Command copied." : "Commands are shown for the UI preview; nothing runs from this page.")}</p></div></div>
      <div className={styles.step}><span>03</span><div><h3>Configure your cluster</h3><p>Choose a plan and prepare a cluster configuration for your databases.</p><Link href={`${clusterPath(userId)}/new`} className={styles.primary}>Create a cluster configuration</Link></div></div>
    </section>
  </div></main>;
}
