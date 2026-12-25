"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Check, Copy, TerminalWindow } from "@phosphor-icons/react";
import { useDashboard } from "./dashboard-shell";
import { clusterPath } from "@/lib/dashboard/cluster-config";
import styles from "./cli-connection-page.module.css";

const subscribeOrigin = () => () => {};
const readOrigin = () => window.location.origin;
const serverOrigin = () => '';
const downloads = {
  windows: { label: 'Windows (64-bit)', file: 'pollybase-windows-amd64.exe', name: 'pollybase.exe', executable: '.\\pollybase.exe' },
  linux: { label: 'Linux (64-bit)', file: 'pollybase-linux-amd64', name: 'pollybase', executable: './pollybase' },
  macArm: { label: 'macOS (Apple silicon)', file: 'pollybase-macos-arm64', name: 'pollybase', executable: './pollybase' },
  macIntel: { label: 'macOS (Intel)', file: 'pollybase-macos-amd64', name: 'pollybase', executable: './pollybase' },
};

export default function CliConnectionPage() {
  const { userId } = useDashboard();
  const query = useSearchParams();
  const [workspace, setWorkspace] = useState(query.get("workspace") ?? "my-workspace");
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const origin = useSyncExternalStore(subscribeOrigin, readOrigin, serverOrigin);
  const [platform, setPlatform] = useState<keyof typeof downloads>("windows");
  const download = downloads[platform];
  const valid = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(workspace) && workspace.length >= 2 && workspace.length <= 63;
  const command = !origin ? "Preparing connection command…" : valid ? `${download.executable} connect ${origin} --workspace ${workspace}` : "Enter a valid workspace slug to generate a command.";

  async function copy() {
    if (!valid || !origin) return;
    try { await navigator.clipboard.writeText(command); setCopied(true); setCopyError(""); }
    catch { setCopyError("Copy isn’t available in this browser. Select and copy the command directly."); }
  }

  return <main className={styles.main}><div className={styles.content}>
    <Link href={clusterPath(userId)} transitionTypes={["cluster-navigation"]} className={styles.back}><ArrowLeft size={14} />Your clusters</Link>
    <header className={styles.heading}><span className={styles.icon}><TerminalWindow size={25} /></span><h1>Connect via CLI</h1><p>Prepare your workspace connection from the terminal.</p></header>
    <section className={styles.card} aria-labelledby="cli-config-title"><div className={styles.cardHeader}><h2 id="cli-config-title">Workspace connection</h2><span>CLI</span></div>
      <div className={styles.step}><span>01</span><div><h3>Choose your workspace</h3><p>Use a short, readable identifier for this workspace.</p><label htmlFor="cli-workspace">Workspace slug</label><input id="cli-workspace" value={workspace} maxLength={63} autoComplete="off" spellCheck={false} aria-invalid={!valid} aria-describedby={!valid ? "cli-workspace-error" : undefined} onChange={event => { setWorkspace(event.target.value); setCopied(false); setCopyError(""); }} />{!valid && <p id="cli-workspace-error" className={styles.error}>Use lowercase letters and numbers separated by hyphens.</p>}</div></div>
      <div className={styles.step}><span>02</span><div><h3>Run the connection command</h3><p>Download the standalone CLI to your PC. It opens this website to sign in with GitHub or email and approve access. No account password is needed for GitHub. The terminal then asks for your separate cluster password.</p><label htmlFor="cli-platform">Your operating system</label><select id="cli-platform" value={platform} onChange={event=>{setPlatform(event.target.value as keyof typeof downloads);setCopied(false);}}>{Object.entries(downloads).map(([key,item])=><option key={key} value={key}>{item.label}</option>)}</select><p><a className={styles.primary} href={`/downloads/${download.file}`} download={download.name}>Download Pollybase CLI</a> <a href="/downloads/SHA256SUMS" download>Checksums</a></p><p>Open a terminal in your download folder. {platform === 'windows' ? 'Keep the filename pollybase.exe.' : 'Keep the filename pollybase and run chmod +x pollybase first.'}</p><div className={styles.command}><code>{command}</code><button type="button" disabled={!valid || !origin} aria-label={copied ? "Command copied" : "Copy connection command"} onClick={copy}>{copied ? <Check size={17} /> : <Copy size={17} />}</button></div><p className={styles.status} role="status">{copyError || (copied ? "Command copied." : "The CLI uses the website URL above. No project checkout, Python, or Go installation is needed.")}</p></div></div>
      <div className={styles.step}><span>03</span><div><h3>Configure your cluster</h3><p>Choose a plan and prepare a cluster configuration for your databases.</p><Link href={`${clusterPath(userId)}/new`} transitionTypes={["cluster-navigation"]} className={styles.primary}>Create a cluster configuration</Link></div></div>
    </section>
  </div></main>;
}
