"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { readExplorer } from "@/lib/clusters/explorer-request";
import type { Source, Table } from "@/lib/clusters/explorer";
import { MigrationSpinner } from "./migration-progress";
import styles from "./workspace-data.module.css";

type Migration = {
  id: string;
  nodes: string[];
  records: number;
  importState: string;
  groupState?: string;
  table: { online?: boolean; sourceId: string; schema: string; table: string };
};

type Member = {
  id: string;
  status: string;
  storage: null | { records: number; samples: { key: string; document: Record<string, unknown> }[] };
};

function copying(item: Migration) {
  return item.importState === "running" || item.importState === "queued" ||
    item.groupState === "migrating" || item.groupState === "queued";
}

async function status<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await dashboardFetch(path, { cache: "no-store", signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]) });
  if (!response.ok) throw Error("Migration status unavailable");
  return response.json();
}

// One in-flight read per panel. Hidden workspace tabs stay mounted.
function useVisiblePoll(key: string, read: (signal: AbortSignal) => Promise<number>) {
  const root = useRef<HTMLDivElement>(null);
  const run = useEffectEvent(read);
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = false;
    async function poll() {
      clearTimeout(timer);
      timer = undefined;
      if (running || controller.signal.aborted || document.hidden || !element?.getClientRects().length) return;
      running = true;
      try {
        const delay = await run(controller.signal);
        if (!controller.signal.aborted && delay) timer = setTimeout(poll, delay);
      } finally { running = false; }
    }
    const observer = new ResizeObserver(() => {
      if (!timer && !running && element.getClientRects().length) void poll();
    });
    observer.observe(element);
    document.addEventListener("visibilitychange", poll);
    window.addEventListener("focus", poll);
    return () => {
      controller.abort();
      clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", poll);
      window.removeEventListener("focus", poll);
    };
  }, [key]);
  return root;
}

function Preview({cluster, migration, sources}: {cluster: string; migration: Migration; sources: Source[]}) {
  const [snapshot, setSnapshot] = useState<{members: Member[]; columns: Table["columns"]; checkedAt: string}>();
  const [delayed, setDelayed] = useState(false);
  const root = useVisiblePoll(migration.id, async signal => {
    try {
      // Use only columns visible in the source catalog and honor its masking rules.
      const {sourceId, schema, table} = migration.table;
      const columns = snapshot?.columns ?? (await readExplorer<{tables: Table[]}>(cluster, sourceId, {catalog:true}, signal))
        .tables.find(item => item.schema === schema && item.name === table)?.columns;
      if (!columns?.length) throw Error("Source columns unavailable");
      const data = await status<{members: Member[]; checkedAt: string}>(`/api/clusters/${cluster}/sharding/${migration.id}/placement`, signal);
      if (!signal.aborted) {
        setSnapshot({...data, columns});
        setDelayed(false);
      }
    } catch { if (!signal.aborted) setDelayed(true); }
    return 5000;
  });
  return <div ref={root} className={styles.preview}>
    <div className={styles.previewNote}>
      Read-only · Up to five copied rows per selected database · {delayed ? "Updates delayed, retrying…" : snapshot ? "Updates every 5 seconds" : "Loading copies…"}
      {snapshot && <time dateTime={snapshot.checkedAt}>Checked {new Date(snapshot.checkedAt).toLocaleTimeString()}</time>}
    </div>
    {snapshot && sources.map(source => {
      const member = snapshot.members.find(item => item.id === source.id);
      const storage = member?.storage;
      return <div key={source.id}>
        <strong>{source.name} · {storage ? storage.records.toLocaleString()+" stored" : member?.status === "preparing" ? "Preparing storage" : "Storage unavailable"}</strong>
        {storage && (storage.samples.length ? <div className={styles.scroll}><table aria-label={source.name+" copied rows"}>
          <thead><tr>{snapshot.columns.map(col => <th key={col.name}>{col.name}</th>)}</tr></thead>
          <tbody>{storage.samples.map(sample => <tr key={sample.key}>{snapshot.columns.map(col => {
            const value = sample.document[col.name];
            return <td key={col.name}>{col.sensitive ? "••••••" : value == null ? "NULL" : typeof value === "string" ? value : JSON.stringify(value)}</td>;
          })}</tr>)}</tbody>
        </table></div> : <p>{storage.records ? "Waiting for row samples…" : "No rows copied to this database yet."}</p>)}
      </div>;
    })}
  </div>;
}

type Props = {
  cluster: string;
  sources: Source[];
  databases: Source[];
  revision: number;
  refresh: () => void;
  openTable: (ids: string[], schema: string, name: string) => void;
};

export default function ExplorerMigration({cluster, sources, databases, revision, refresh, openTable}: Props) {
  const [active, setActive] = useState<Migration[]>([]);
  const [published, setPublished] = useState<Migration[]>([]);
  const [choice, setChoice] = useState("");
  const [preview, setPreview] = useState("");
  const [delayed, setDelayed] = useState(false);
  const selected = sources.map(source => source.id);
  const root = useVisiblePoll(JSON.stringify([cluster, revision, selected]), async signal => {
    if (!selected.length) return 0;
    try {
      const {collections} = await status<{collections: Migration[]}>(`/api/clusters/${cluster}/sharding`, signal);
      if (signal.aborted) return 0;
      const relevant = collections.filter(item => item.table?.online && selected.some(id => item.nodes.includes(id) || item.table.sourceId === id));
      const next = relevant.filter(copying);
      const finished = relevant.filter(item => item.importState === "succeeded" && !copying(item));
      const newlyPublished = finished.filter(item => active.some(old => old.id === item.id));
      setPublished(previous => [...newlyPublished, ...previous.filter(old => finished.some(item => item.id === old.id))]);
      setActive(next);
      setDelayed(false);
      if (newlyPublished.length) {
        setPreview("");
        refresh();
      }
      return next.length ? 4000 : 0;
    } catch {
      if (!signal.aborted) setDelayed(true);
      return 10000;
    }
  });
  const relevant = active.filter(item => selected.some(id => item.nodes.includes(id) || item.table.sourceId === id));
  const item = relevant.find(entry => entry.id === choice) ?? relevant[0];
  const source = databases.find(db => db.id === item?.table.sourceId);
  return <div ref={root} className={styles.migrationSlot}>
    {published.map(entry => <div key={entry.id} className={styles.migrationBar}>
      <strong>{entry.table.schema}.{entry.table.table}</strong>
      <span role="status">Sharding is active. Each database shows its own rows.</span>
      <button type="button" onClick={() => openTable(entry.nodes, entry.table.schema, entry.table.table)}>Open all shards</button>
      <button type="button" onClick={() => setPublished(list => list.filter(row => row.id !== entry.id))}>Dismiss</button>
    </div>)}
    {item && <div className={styles.migration}>
      <div className={styles.migrationBar}>
        <MigrationSpinner/>
        {relevant.length > 1 ? <select aria-label="Copying table" value={item.id} onChange={event => setChoice(event.target.value)}>
          {relevant.map(entry => <option key={entry.id} value={entry.id}>{entry.table.schema}.{entry.table.table}</option>)}
        </select> : <strong>{item.table.schema}.{item.table.table}</strong>}
        <span>{delayed ? "Updates delayed" : item.records.toLocaleString()+" rows copied across shards"} · Copies stay private until activation.</span>
        {source && <button type="button" onClick={() => {setPreview(""); openTable([source.id], item.table.schema, item.table.table)}}>Open source · {source.name}</button>}
        <button type="button" aria-expanded={preview === item.id} onClick={() => setPreview(preview === item.id ? "" : item.id)}>
          {preview === item.id ? "Hide preview" : "Preview copies"}
        </button>
      </div>
      {preview === item.id && <Preview key={item.id} cluster={cluster} migration={item} sources={sources.filter(db => item.nodes.includes(db.id))}/>}
    </div>}
  </div>;
}
