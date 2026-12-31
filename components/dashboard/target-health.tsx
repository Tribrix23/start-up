"use client";
import { useEffect, useState } from "react";
import type { ReplicationTarget } from "@/lib/clusters/replication";

function mib(bytes?: number | null) {
  return bytes == null ? "unknown" : (bytes / 1048576).toLocaleString(undefined, {maximumFractionDigits: 2}) + " MiB";
}

function SampleAge({until}: {until: string}) {
  const [expired, setExpired] = useState<string>();
  useEffect(() => {
    const timer = setTimeout(() => setExpired(until), Math.max(0, Date.parse(until) - Date.now()));
    return () => clearTimeout(timer);
  }, [until]);
  return expired === until ? <strong>Stale reading. Refresh status.</strong> : null;
}

export default function TargetHealth({target, managed, incremental}: {target: ReplicationTarget; managed: boolean; incremental: boolean}) {
  const {wal, pendingKeys, copiedRows} = target;
  if (target.state === "stopped") return <small>{target.message}</small>;
  if (managed) return <>
    <small>{target.message}</small>
    {incremental && copiedRows != null && <small>{copiedRows.toLocaleString()} rows copied</small>}
    {incremental && pendingKeys != null && <small>
      {pendingKeys > 10000 ? "10,000+" : pendingKeys.toLocaleString()} pending keys
      {target.oldestPendingAt && " since " + new Date(target.oldestPendingAt).toLocaleString()}
    </small>}
  </>;
  return <>
    <small>{target.message}</small>
    <small>WAL backlog {mib(target.lagBytes)}</small>
    {wal?.sampledAt && <>
      {wal.validUntil && <SampleAge until={wal.validUntil}/>}
      <details>
        <summary>WAL risk {wal.risk || "unknown"}</summary>
        <small>Slot {wal.status || "unknown"} / retained {mib(wal.retainedBytes)}</small>
        <small>Retention headroom {mib(wal.safeBytes)}</small>
        <small>Free disk {mib(wal.diskAvailableBytes)}</small>
        <small>WAL generation {wal.bytesPerSecond == null ? "unknown" : mib(wal.bytesPerSecond) + "/s"}</small>
        <small>Restart {wal.restartLsn ?? "unknown"} / confirmed {wal.confirmedFlushLsn ?? "unknown"}</small>
        <small>Last message {wal.lastMessageAt ? new Date(wal.lastMessageAt).toLocaleString() : "unknown"}</small>
        <small>Measured {new Date(wal.sampledAt).toLocaleString()}</small>
      </details>
    </>}
  </>;
}
