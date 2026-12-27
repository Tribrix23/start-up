"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CaretUpDown, Check, Plus } from "@phosphor-icons/react";
import { clusterPath, workspacePath, resolveCluster } from "@/lib/dashboard/cluster-config";
import { useDashboard } from "./dashboard-shell";
import styles from "./cluster-workspace.module.css";

export default function WorkspaceSwitcher({ clusterId }: { clusterId: string }) {
  const { userId, drafts } = useDashboard();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const currentName=resolveCluster(drafts,clusterId)?.name??clusterId;
  const clusters=drafts.map(draft=>({name:draft.name,reference:draft.id??draft.name}));
  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => { if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); trigger.current?.focus({ preventScroll: true }); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("focusin", outside); document.removeEventListener("keydown", escape); };
  }, [open]);
  return <div className={styles.switcher} ref={root}>
    <button type="button" ref={trigger} className={styles.switcherTrigger} aria-label={`Select cluster: ${currentName}`} aria-expanded={open} aria-controls={open ? "workspace-cluster-menu" : undefined} onClick={() => setOpen(!open)}><span>{currentName}</span><CaretUpDown size={15} /></button>
    {open && <div id="workspace-cluster-menu" className={styles.switcherMenu}><span>Your clusters</span>{clusters.map(({name,reference}) => <Link key={reference} href={workspacePath(userId, reference)} aria-current={reference === clusterId ? "page" : undefined} onClick={() => setOpen(false)}>{name}{reference === clusterId && <Check size={15} />}</Link>)}<Link href={clusterPath(userId)} onClick={() => setOpen(false)}>All clusters</Link><Link className={styles.create} href={`${clusterPath(userId)}/new`} onClick={() => setOpen(false)}><Plus size={15} />Create cluster</Link></div>}
  </div>;
}
