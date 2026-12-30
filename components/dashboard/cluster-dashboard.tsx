"use client";
import { dashboardFetch, reconnected } from "@/lib/dashboard/dashboard-fetch";

import Link from "next/link";
import ClusterCard from "./cluster-card";
import { useEffect, useState } from "react";
import { GridFour, MagnifyingGlass, Plus, ShieldCheck, TerminalWindow, TreeStructure } from "@phosphor-icons/react";
import { useDashboard } from "./dashboard-shell";
import { clusterPath } from "@/lib/dashboard/cluster-config";
import { blueprints } from "@/lib/dashboard/blueprints";
import styles from "./cluster-dashboard.module.css";

function TopologyPreview() {
  return <svg viewBox="0 0 300 190" fill="none" role="img" aria-label="Primary database connected to two read mirrors">
    <path d="M100 95C145 95 150 45 205 45M100 95C145 95 150 135 205 135" stroke="#a4aec0" strokeWidth="1.4" strokeDasharray="4 4" />
    {["M100 95C145 95 150 45 205 45", "M100 95C145 95 150 135 205 135"].map((path, index) => <g key={path} aria-hidden="true">
      <path d={path} pathLength={100} className={`${styles.connectionFlow} ${styles.connectionGlow}`} style={{ animationDelay: `${index * -1.4}s` }} />
      <path d={path} pathLength={100} className={styles.connectionFlow} style={{ animationDelay: `${index * -1.4}s` }} />
    </g>)}
    {[{ x: 25, y: 61, primary: true, name: "primary-node" }, { x: 205, y: 16, primary: false, name: "mirror-01" }, { x: 205, y: 107, primary: false, name: "mirror-02" }].map(node => <g key={node.name} transform={`translate(${node.x} ${node.y})`}>
      <path d="M0 12V54C0 68 72 68 72 54V12" fill="white" stroke={node.primary ? "#7664df" : "#a4aec0"} strokeWidth="1.4" strokeDasharray="4 3" />
      <ellipse cx="36" cy="12" rx="36" ry="11" fill={node.primary ? "#f0edff" : "#fafbfc"} stroke={node.primary ? "#7664df" : "#a4aec0"} strokeWidth="1.4" strokeDasharray="4 3" />
      {node.primary && <text x="36" y="43" textAnchor="middle" fill="#7562db" fontSize="18">+</text>}
      <text x="36" y="82" textAnchor="middle" fill="#8a94a5" fontSize="9" fontFamily="monospace">{node.name}</text>
    </g>)}
  </svg>;
}

export function ClusterBlueprints({userId}: {userId:string}) {
  return <section className={styles.blueprints} aria-label="Cluster blueprints">
    <h2>Start from a blueprint</h2>
    <div>{blueprints.map((blueprint, index) => {
      const Icon = [TreeStructure, GridFour, ShieldCheck][index];
      return <Link key={blueprint.slug} href={`${clusterPath(userId)}/blueprints/${blueprint.slug}`} transitionTypes={["cluster-navigation"]}>
        <h3><Icon size={18} aria-hidden="true" />{blueprint.name}</h3><p>{blueprint.description}</p>
      </Link>;
    })}</div>
  </section>;
}

export default function ClusterDashboard({ userId }: { userId: string }) {
  const { drafts, removeCluster } = useDashboard();
  const [query, setQuery] = useState("");
  const [counts,setCounts]=useState<Record<string,number|null>|null>(null);
  useEffect(()=>{
    const controller=new AbortController();
    async function load(){
      try{
        const response=await dashboardFetch('/api/clusters',{cache:'no-store',signal:controller.signal});
        if(!response.ok)throw Error('Could not load cluster counts.');
        const data=await response.json();
        if(!controller.signal.aborted)setCounts(Object.fromEntries(data.clusters.map((cluster:{id:string;databaseCount?:number})=>[cluster.id,typeof cluster.databaseCount==='number'&&Number.isInteger(cluster.databaseCount)&&cluster.databaseCount>=0?cluster.databaseCount:null])));
      }catch{if(!controller.signal.aborted)setCounts(previous=>previous??{});}
    }
    void load();window.addEventListener('focus',load);window.addEventListener(reconnected,load);
    return()=>{controller.abort();window.removeEventListener('focus',load);window.removeEventListener(reconnected,load);};
  },[]);
  const newPath = `${clusterPath(userId)}/new`;
  const filtered = drafts.filter(draft => `${draft.name} ${draft.plan}`.toLowerCase().includes(query.trim().toLowerCase()));

  if (drafts.length > 0) return <main className={`${styles.main} ${styles.directoryMain}`}>
    <div className={styles.directory}>
      <div className={styles.title}><h1>Your clusters</h1></div>
      <div className={styles.directoryToolbar}>
        <div className={styles.clusterSearch}><MagnifyingGlass size={18} aria-hidden="true" /><input type="search" aria-label="Search for a cluster" placeholder="Search for a cluster" value={query} onChange={event => setQuery(event.target.value)} maxLength={100} /></div>
        <div className={styles.directoryActions}>
          <Link className={styles.cliLink} href={`${clusterPath(userId)}/connect-cli`} transitionTypes={["cluster-navigation"]}><TerminalWindow size={16} aria-hidden="true" />Connect via CLI</Link>
          <Link className={styles.directoryCreate} href={newPath} transitionTypes={["cluster-navigation"]}><Plus size={16} />New cluster</Link>
        </div>
      </div>
      <section className={styles.clusterGrid} aria-label="Your clusters" aria-live="polite">
        {filtered.map(draft => <ClusterCard key={draft.id ?? draft.name} cluster={draft} userId={userId} onDelete={removeCluster} databaseCount={counts===null?undefined:counts[draft.id??'']??null} />)}
      </section>
      {filtered.length === 0 && <div className={styles.noClusters} role="status"><MagnifyingGlass size={24} aria-hidden="true" /><h2>No clusters found</h2><p>Try a different name or plan.</p><button type="button" onClick={() => setQuery("")}>Clear search</button></div>}
      <ClusterBlueprints userId={userId} />
    </div>
  </main>;

  return <>
    <main className={styles.main}>
      <div className={styles.workspace}>
        <div className={styles.title}><div><h1>Your clusters</h1></div><p>No clusters provisioned yet</p></div>
        <section className={styles.hero}>
          <div className={styles.heroContent}><span className={styles.ready}>Ready to connect</span><h2>Create your first cluster</h2><p>Group your AWS RDS, Neon, Supabase, or MongoDB Atlas databases into a single control plane for routing, sharding, and replication.</p><div className={styles.heroActions}><Link className={styles.primary} href={newPath} transitionTypes={["cluster-navigation"]}><Plus size={16} />New cluster</Link><Link href={`${clusterPath(userId)}/connect-cli`} transitionTypes={["cluster-navigation"]}><TerminalWindow size={16} />Connect via CLI</Link></div></div>
          <div className={styles.preview}><TopologyPreview /></div>
        </section>
        <ClusterBlueprints userId={userId} />
      </div>
    </main>
  </>;
}
