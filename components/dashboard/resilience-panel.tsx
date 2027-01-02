"use client";
import AvailabilityRecovery from "./availability-recovery";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";

import { useRef, useState } from "react";
import { replicationLabels, type ReplicationSnapshot } from "@/lib/clusters/replication";
import styles from "./workspace-policies.module.css";

type Props = {
  clusterId: string;
  snapshot: ReplicationSnapshot | null;
  error: string;
  refresh: () => Promise<void>;
  openReplication: () => void;
};

export default function ResiliencePanel({ clusterId, snapshot, error, refresh, openReplication }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [choice, setChoice] = useState<{job: string; target: string; name: string; table: string; prepare:boolean; prepared:boolean} | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const jobs = snapshot?.jobs.filter(job => job.state !== "stopped" || job.promoted) ?? [];

  async function promote() {
    if (!choice || typed !== choice.table || busy) return;
    setBusy(true);
    setProblem("");
    try {
      const response = await dashboardFetch(`/api/clusters/${clusterId}/replication/${choice.job}/${choice.prepare?"prepare-promotion":"promote"}`, {
        method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({ confirm: true, targetId: choice.target, table: typed, requirePreparation: choice.prepared }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || "Check replication status before retrying.");
      dialog.current?.close();
      await refresh();
    } catch (reason) {
      setProblem((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <AvailabilityRecovery clusterId={clusterId} snapshot={snapshot}/>
    <article className={styles.draft}>
      <h2>Automatic read fallback</h2>
      <p>For eligible gateway reads, Pollybase checks replication health, skips slow or unavailable replicas and retries a failed connection on another eligible replica or the source. Strong reads stay on the source.</p>
      <p>Automatic recovery and outage failover are opt-in above. Outage mode requires registered external fencing and explicit data-loss consent. Planned promotion remains available below for a reachable source and one healthy asynchronous replica, one table at a time.</p>
      {error ? <p role="alert">{error}</p> : !snapshot ? <p>Checking replication…</p> :
        !jobs.some(job => job.state !== "stopped") && <p>No active replicated tables. Reads stay on the requested database.</p>}
      <button type="button" className={styles.edit} onClick={openReplication}>View replication</button>
    </article>
    {jobs.map(job => {
      const targets = snapshot?.targets.filter(t => t.jobId === job.id) ?? [];
      const target = targets[0];
      const table = job.schema + "." + job.table;
      const eligible = !error && snapshot?.limits.active && job.mode === "asynchronous" && job.desired === "active" &&
        job.state === "streaming" && targets.length === 1 && target.state === "streaming" &&
        target.lagBytes !== null && target.lagBytes >= 0 && target.lagBytes <= 1048576 &&
        !!target.wal?.validUntil && ["healthy","warning"].includes(target.wal.risk ?? "");
      const check=job.preparation;
      function choose(prepare:boolean) {
        setChoice({job:job.id,target:target.id,name:target.name,table,prepare,prepared:!prepare && check?.state==="ready"});
        setTyped(""); setProblem(""); dialog.current?.showModal();
      }
      return <article key={job.id} className={styles.draft}>
        <h2>{table} <small>{job.promoted && job.state === "stopped" ? "Promoted" : replicationLabels[job.state]}</small></h2>
        <p>{job.message}</p>
        {targets.map(t => <p key={t.id}>{t.name} · {replicationLabels[t.state] ?? t.state} · <code>{t.connectionId}</code></p>)}
        {!job.promoted && check?.state==="queued" && <p>Comparing both tables while writes continue. Promotion needs separate confirmation.</p>}
        {!job.promoted && check?.state==="cleanup" && <p>Removing temporary change tracking before another attempt.</p>}
        {!job.promoted && check?.state==="failed" && <p>The comparison failed or expired. Check replication and permissions before preparing again.</p>}
        {!job.promoted && check?.state==="ready" && check.validUntil && <p>Compared {check.rows?.toLocaleString()} keys. Confirm by {new Date(check.validUntil).toLocaleTimeString()} to recheck recent changes during the switch.</p>}
        {eligible && (!check || check.state==="failed") && <button type="button" className={styles.edit} onClick={()=>choose(true)}>Prepare large table</button>}
        {eligible && check?.state!=="queued" && check?.state!=="cleanup" && <button type="button" className={styles.edit} onClick={()=>choose(false)}>Promote replica</button>}
      </article>;
    })}
    <dialog ref={dialog} className={styles.dialog} aria-label={choice?.prepare?"Prepare table comparison":"Confirm table promotion"} onCancel={event => {if (busy) event.preventDefault();}}>
      {choice?.prepare ? <>
      <h2>Compare {choice.table} with {choice.name}?</h2>
      <p>Pollybase reads both tables and temporarily installs triggers that track changed keys on both databases. This adds write overhead and requires permission to create tables and triggers.</p>
      <p>Keep using the source. When the comparison is ready, you have three minutes to confirm promotion separately. If too many rows change, repeat during a quieter period.</p>
      </> : <>
      <h2>Promote {choice?.name}?</h2>
      <p>Pause application writes first. Pollybase will compare the rows, permanently block normal writes to the old source table and detach the replica. Wait for Promoted before switching your application to the destination database ID.</p>
      <p>Other tables, application connections and database permissions will stay unchanged. Recovery may require a database administrator.</p></>}
      <label>Type {choice?.table} to confirm<input value={typed} autoComplete="off" disabled={busy} onChange={event=>setTyped(event.target.value)}/></label>
      {problem && <p role="alert">{problem}</p>}
      <footer>
        <button type="button" disabled={busy} className={styles.edit} onClick={()=>dialog.current?.close()}>Cancel</button>
        <button type="button" disabled={busy || typed !== choice?.table} className={styles.primary} onClick={()=>void promote()}>{busy ? "Checking tables…" : choice?.prepare ? "Start comparison" : "Block source writes and promote"}</button>
      </footer>
    </dialog>
  </>;
}
