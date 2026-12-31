"use client";
import {useState} from "react";
import Link from "./workspace-link";
import {ArrowSquareOut, Cpu, Database, Globe, Info, CaretDown} from "@phosphor-icons/react";
import styles from "./infrastructure-panel.module.css";
import ActionNotice from "./action-notice";
import {computeRates, estimateHours, formatComputePrice, computeQuote, dollars} from "@/lib/clusters/compute-pricing";
import {clusterStorageView, maximumPartitionBytes, type StoragePartition} from "@/lib/clusters/infrastructure-storage";

export type Infrastructure = {
 clusterId?:string;region?:string;
 gatewaySlots?:Record<string,number>;regionalSeedRows?:number;regionalApplyRows?:number;
 shardingBase?:number;shardingMax?:number;shardingBonus?:Record<string,number>;
 eligibleComputeTiers?:string[];computePlanName?:string;computeTierRequirements?:Record<string,string>;
 computeReady?:boolean;
 queueTimeoutMs?:number;poolAcquireTimeoutMs?:number;shardScanRows?:number;shardScanBytes?:number;
 sharedProviderSlots?:number;
 compute?:{name:string;maxConcurrentRequests:number;requestTimeoutSeconds:number};
 storageFrozen?:boolean;
 partitions?:StoragePartition[];
 tier:string;otherActiveComputeTiers?:string[];endpointReference:string;databaseCount:number;allocatedBytes:string;usedBytes:string;
 requestedTier?:string;poolMaxConnections?:number;poolPlanLimit?:number;poolPlanName?:string;
 accountStorage?:{limitBytes:string;documentBytes:string;reservedBytes:string;backupBytes:string;availableBytes:string};
 databases?:{id:string;name:string;allocatedBytes:string;usedBytes:string}[];
 pooling?:{activePools:number;totalConnections:number;acquiredConnections:number;idleConnections:number;activePoolCapacity:number;maxConnectionsPerPool:number};
 observedAt?:string;
};
export type InfrastructureChange={requestedInfrastructureTier?:string;poolMaxConnections?:number;storage?:{databaseId:string;capacityBytes:number;clusterId?:string}};
const tiers=[
 {...computeRates.starter_edge,description:"Shared gateway included with your plan.",features:["Shared gateway compute","Configurable provider pools","PollyDB storage allocations"]},
 {...computeRates.shared_micro,description:"A small compute allocation for lightweight applications.",features:["Pooled capacity","Shared compute request","Provisioning after confirmation"]},
 {...computeRates.shared_small,description:"More parallel requests for growing applications.",features:["Pooled capacity","Shared compute request","Provisioning after confirmation"]},
 {...computeRates.shared_medium,description:"Higher shared capacity for growing production workloads.",features:["Pooled capacity","Shared compute request","Provisioning after confirmation"]},
 {...computeRates.dedicated_standard,description:"An entry-level dedicated gateway deployment.",features:["2 vCPU · 4 GiB target","Dedicated compute request","Provisioning after confirmation"]},
 {...computeRates.dedicated_core,description:"Dedicated gateway infrastructure for production workloads.",features:["4 vCPU · 8 GiB target","Dedicated gateway deployment","Provisioning after confirmation"]},
 {...computeRates.dedicated_plus,description:"Additional capacity for larger production workloads.",features:["8 vCPU · 16 GiB target","Dedicated compute request","Provisioning after confirmation"]},
 {...computeRates.enterprise_mesh,description:"Custom infrastructure for larger workloads and deployment requirements.",features:["16 vCPU · 32 GiB target","Custom gateway deployment","Provisioning after confirmation"]},
 {...computeRates.enterprise_scale,description:"A larger dedicated deployment for demanding workloads.",features:["32 vCPU · 64 GiB target","Dedicated compute request","Provisioning after confirmation"]},
 {...computeRates.custom,description:"Define compute requirements for your deployment.",features:["Custom memory target","Custom compute request","Deployment sizing review"]}
];
export function formatStorage(raw:string|number) {
 const bytes=Number(raw);if(!Number.isFinite(bytes)||bytes<0)return "Unavailable";
 if(bytes<1000)return bytes+" B";
 const unit=Math.min(Math.floor(Math.log10(bytes)/3),4);
 return new Intl.NumberFormat(undefined,{maximumFractionDigits:2}).format(bytes/1000**unit)+" "+["B","KB","MB","GB","TB"][unit];
}
function Value({loading,children}:{loading:boolean;children:React.ReactNode}) {
 return loading?<span className={styles.skeleton} role="status" aria-label="Loading value"/>:<>{children}</>;
}
type Props={clusterId:string;data:Infrastructure|null;loading:boolean;busy:boolean;databasesHref:string;topologyHref:string;access:string;onSave:(changes:InfrastructureChange[])=>Promise<void>};
function ResourceEditor({clusterId,data,loading,busy,databasesHref,onSave}:Props) {
 const {partitions,otherAllocated}=clusterStorageView(data,clusterId);
 const [selected,setSelected]=useState(data?.requestedTier||data?.tier||"starter_edge");
 const [pool,setPool]=useState(String(data?.poolMaxConnections??2));
 const [allocations,setAllocations]=useState<Record<string,string>>(()=>Object.fromEntries(partitions.map(d=>[d.id,String(Number(d.allocatedBytes)/1000000)])));
 const [message,setMessage]=useState("");
 const [noticeTone,setNoticeTone]=useState<"success"|"error">("success");
 const [annual,setAnnual]=useState(false);
 const quote=data?.computePlanName && data.otherActiveComputeTiers && data.eligibleComputeTiers?.includes(selected)
  ? computeQuote(data.computePlanName,selected,data.otherActiveComputeTiers,annual?"annual":"monthly") : null;
 const budget=data?.accountStorage;
 const capacity=Number(budget?.limitBytes??0),documents=Number(budget?.documentBytes??0),backups=Number(budget?.backupBytes??0);
 const reserved=Math.max(0,Number(budget?.reservedBytes??0)-documents);
 const used=documents+backups,committed=used+reserved;
 const colors=["#6550ed","#9b7cf6","#bca5fa","#8972d9","#c7baf4","#a69bdf"];
 const segments=[...partitions.map((partition,index)=>({name:partition.label,detail:partition.name,bytes:Number(partition.allocatedBytes),kind:partition.id,color:colors[index%colors.length]})),
  ...(otherAllocated>0?[{name:"Other clusters",detail:"Account storage allocated outside this cluster",bytes:otherAllocated,kind:"other-clusters",color:"#a69bdf"}]:[]),
  {name:"Account backups",detail:"Private backups across all clusters",bytes:backups,kind:"backups",color:"#f2a899"},
  {name:"Available space",detail:"Unallocated plan storage",bytes:Number(budget?.availableBytes??0),kind:"available",color:""}];
 const scale=Math.max(capacity,committed,1);
 const percent=capacity>0?Math.min(100,committed/capacity*100):0;
 const nearlyFull=partitions.filter(db=>Number(db.allocatedBytes)>0&&Number(db.usedBytes)>=Number(db.allocatedBytes)*0.9);
 const changed=selected!==(data?.requestedTier||data?.tier||"starter_edge")||Number(pool)!==data?.poolMaxConnections||partitions.some(d=>Number(allocations[d.id])*1000000!==Number(d.allocatedBytes));
 function reset(){
  setSelected(data?.requestedTier||data?.tier||"starter_edge");setPool(String(data?.poolMaxConnections??2));
  setAllocations(Object.fromEntries(partitions.map(d=>[d.id,String(Number(d.allocatedBytes)/1000000)])));setMessage("");
 }
 async function submit(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();setMessage("");
  const changes:InfrastructureChange[]=[];
  for(const db of partitions){
   const bytes=Number(allocations[db.id])*1000000;
   if(bytes!==Number(db.allocatedBytes))changes.push({storage:{databaseId:db.id,capacityBytes:bytes,clusterId:db.clusterId||undefined}});
  }
  changes.sort((a,b)=>{
   const prior=(change:InfrastructureChange)=>Number(partitions.find(p=>p.id===change.storage?.databaseId)?.allocatedBytes??0);
   return Number((a.storage?.capacityBytes??0)>prior(a))-Number((b.storage?.capacityBytes??0)>prior(b));
  });
  if(Number(pool)!==data?.poolMaxConnections)changes.push({poolMaxConnections:Number(pool)});
  if(selected!==(data?.requestedTier||data?.tier))changes.push({requestedInfrastructureTier:selected==="starter_edge"?"":selected});
  try{await onSave(changes);setNoticeTone("success");setMessage(selected!=="starter_edge"?"Infrastructure saved. Your compute upgrade request is pending confirmation.":"Infrastructure saved.");}
  catch(error){setNoticeTone("error");setMessage((error as Error).message);}
 }
 return <form onSubmit={submit} className={styles.editor}>
  <fieldset disabled={busy||loading||!data}>
   <section className={styles.section}>
    <div className={styles.sectionHeading}><div><h2>Gateway compute</h2><p>Routing, query planning and connection pooling capacity for this cluster.</p><p className={styles.pricingNote}>Optional upgrades in USD per gateway for Singapore or Tokyo. Dedicated estimates use {estimateHours} hours. Shared upgrades use pooled capacity and require confirmation.</p></div><span className={styles.badge} title={data?.computeReady?`${data.compute?.maxConcurrentRequests} concurrent data requests per cluster` : undefined}><Value loading={loading}>{data?.computeReady?`${data.compute?.name} · Active`:"Compute unavailable"}</Value></span></div>
    {data?.computeReady&&data.compute&&<div className={styles.limits}>
     <strong>Active query limits</strong>
     <p>Up to <b>{data.compute.maxConcurrentRequests} simultaneous data requests</b> across this cluster. Each request has a {data.compute.requestTimeoutSeconds}-second deadline, including wait time.</p>
     {data.shardingMax!=null&&data.shardingBase!=null&&<p>Initial sharding ceiling <b>{data.shardingMax.toLocaleString()} rows/sec</b> across this cluster ({data.computePlanName} base {data.shardingBase} + active compute {data.shardingMax-data.shardingBase}). Actual speed depends on regional capacity, row size and database performance. Upgrades apply after activation.</p>}
     {data.regionalSeedRows!=null && data.regionalApplyRows!=null && <p>All clusters in this region share up to {data.regionalSeedRows.toLocaleString()} rows/sec for initial copies and {data.regionalApplyRows.toLocaleString()} rows/sec for replication changes.</p>}
     {data.queueTimeoutMs!=null&&<p>When all slots are busy, requests wait up to {data.queueTimeoutMs/1000} seconds before being turned away. For repeated delays, check Logs &amp; Alerts for slow requests and reduce parallel queries.</p>}
     {data.shardScanRows!=null&&data.shardScanBytes!=null&&<p>Global sorting, range and pattern filters on sharded tables can scan up to {data.shardScanRows.toLocaleString()} rows and {data.shardScanBytes/1048576} MiB. For larger tables, use a record-key lookup.</p>}
    </div>}
    <div className={styles.tiers} role="group" aria-label="Gateway compute tier">{tiers.map(tier=>
     <button key={tier.id} type="button" className={styles.tierOption} data-locked={data ? tier.id!==data.tier&&!data.eligibleComputeTiers?.includes(tier.id) : undefined} disabled={!data||tier.id!==data.tier&&!data.eligibleComputeTiers?.includes(tier.id)} title={data&&tier.id!==data.tier?(data.eligibleComputeTiers?.includes(tier.id)?"Select to request this compute upgrade":"Requires "+(data.computeTierRequirements?.[tier.id]??"an eligible plan")):undefined} aria-pressed={selected===tier.id} onClick={()=>{setSelected(tier.id);setMessage("");}}>
      <div className={styles.tierTop}><strong>{tier.name}</strong>{data?.tier===tier.id&&<span className={styles.current}>Current</span>}{data?.requestedTier===tier.id&&<span className={styles.current}>Requested</span>}</div>
      <div className={styles.rate}>
       <strong>{formatComputePrice(tier)}</strong>
       {tier.hourlyCents != null && tier.monthlyCents != null && <span>{dollars(tier.monthlyCents)} / mo est.</span>}
      </div>
      <p>{tier.description}</p>
      {data&&tier.id!==data.tier&&<span className={styles.price}>{data.eligibleComputeTiers?.includes(tier.id)?`Available on ${data.computePlanName}`:`Requires ${data.computeTierRequirements?.[tier.id]??'eligible plan'}`}</span>}
      <ul>
       {data?.gatewaySlots?.[tier.id]!=null&&<li><Cpu size={14}/><span>Up to {data.gatewaySlots[tier.id]} concurrent requests</span></li>}
       {data?.shardingBonus?.[tier.id]!=null&&<li><Globe size={14}/><span>
        {tier.id==="starter_edge"?"Plan rate only":`+${data.shardingBonus[tier.id].toLocaleString()} rows/sec`} · initial sharding
        {data.shardingBase!=null&&data.eligibleComputeTiers?.includes(tier.id)&&<strong style={{display:"block"}}>Up to {Math.min(data.shardingBase+data.shardingBonus[tier.id],data.regionalSeedRows??Infinity).toLocaleString()} rows/sec in this region</strong>}
       </span></li>}
       {tier.features.map((feature,i)=><li key={feature}>{i===0?<Cpu size={14}/>:i===1?<Database size={14}/>:<Globe size={14}/>}<span>{feature}</span></li>)}</ul>
     </button>)}</div>
    {quote ? <div className={styles.limits}>
     <strong aria-live="polite">Estimated account total {dollars(quote.total)} / month</strong>
     <p>{data?.computePlanName} {dollars(quote.subscription)} + selected and other active gateways {dollars(quote.compute)} − monthly compute credit {dollars(quote.credit)}</p>
     <label><input type="checkbox" checked={annual} onChange={event=>setAnnual(event.target.checked)}/> Estimate with annual subscription pricing</label>
     <p>One credit per account. Excludes other pending requests, data transfer, database storage and taxes. This estimate does not change your billing cycle.</p>
    </div> : data && <p>Contact us to confirm your account total before activation.</p>}
    {selected!=="starter_edge"&&<p className={styles.upgradeNote}>Saving requests {tiers.find(t=>t.id===selected)?.name}. We confirm the price with you before activation or billing.</p>}
   </section>
   <section className={styles.section}>
    <div className={styles.sectionHeading}><div><h2>Edge routing &amp; failover</h2><p>Regional gateway deployments for this cluster.</p></div><button type="button" className={styles.secondary} disabled title="Regional provisioning is not available yet">+ Add edge region</button></div>
    <div className={styles.tableFrame}><table><thead><tr><th>Region</th><th>Role</th><th>Status</th><th>Latency</th></tr></thead><tbody><tr><td colSpan={4} className={styles.empty}>Additional edge regions are not provisioned for this cluster.</td></tr></tbody></table></div>
   </section>
   <section className={styles.section}>
    <div className={styles.sectionHeading}><div><h2>Disk &amp; pooler</h2><p>Provisioned storage allocation and gateway connection pool limits.</p></div><Link href={databasesHref}>Manage databases <ArrowSquareOut size={13}/></Link></div>
    <div className={styles.card}>
     <div className={styles.storageHeader}><span><Value loading={loading}>{budget?<>{formatStorage(committed)} allocated of <strong>{formatStorage(capacity)}</strong></>:"Storage allowance unavailable"}</Value></span><Info size={15} aria-label="Database allocation includes both stored documents and unused capacity assigned to your databases. The allowance is shared across your clusters. WAL and system storage are managed on the shared host."/></div>
     <div className={styles.meter} role="meter" aria-label="Account storage allowance committed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={formatStorage(committed)+" committed of "+formatStorage(capacity)}>
      {segments.map(segment=><span key={segment.kind} data-storage={segment.kind} style={{width:(budget?segment.bytes/scale*100:0)+"%",background:segment.color||undefined}} title={segment.name+" · "+segment.detail+": "+formatStorage(segment.bytes)}/>)}
     </div>
     <div className={styles.legend}>{segments.map(segment=><span key={segment.kind} title={budget?segment.detail+" · "+formatStorage(segment.bytes):"Unavailable"}><i data-storage={segment.kind} style={{background:segment.color||undefined}}/>{segment.name} <Value loading={loading}>{budget?formatStorage(segment.bytes):"—"}</Value></span>)}</div>
     <p className={styles.allowanceNote}>Account allowance shared across all your clusters. {budget?formatStorage(used)+" stored in data and backups.":""}</p>
     {budget&&capacity>0&&percent>=90&&committed<=capacity&&<div className={styles.warning} role="status">
      <strong>{formatStorage(budget.availableBytes)} left to allocate</strong>
      <p>Existing partitions can still use their reserved space. To make room for new allocations or backups, shrink unused allocations, remove old backups or upgrade your plan.</p>
     </div>}
     {nearlyFull.length>0&&<div className={styles.warning} role="status">
      {nearlyFull.map(db=><div key={db.id}><strong>{db.label} · {db.name}</strong> — {formatStorage(db.usedBytes)} of {formatStorage(db.allocatedBytes)} used</div>)}
      <p>Writes that exceed a partition’s size will fail. Free space or increase its size under Storage partitions.</p>
     </div>}
     {budget&&committed>capacity&&<p role="alert">Your allocations and backups exceed the current plan allowance.</p>}
     <div className={styles.settings}>
      {data?.storageFrozen&&<p className={styles.frozenNotice} role="alert">PollyDB partitions are frozen because allocations exceed your current plan allowance. Reduce allocations, free storage or upgrade to restore access. Your data is retained.</p>}
      <details className={styles.partitionGroup}>
       <summary><div><strong>Storage partitions</strong><p>Only this cluster’s partitions are listed here. Adjust their allocated capacity.</p></div><span>{loading?"…":partitions.length+" partitions"}<CaretDown size={16}/></span></summary>
       <div className={styles.partitionList}>
        {partitions.map(db=>{
         const minimum=Math.max(1,Math.ceil(Number(db.usedBytes)/1000000));
         const original=Number(db.allocatedBytes);
         const others=partitions.filter(p=>p.id!==db.id).reduce((total,p)=>total+Number(allocations[p.id]??Number(p.allocatedBytes)/1000000)*1000000,0);
         const maximum=Math.floor(maximumPartitionBytes(capacity,backups,otherAllocated,others,original)/1000000);
         return <details key={db.id} className={styles.partition}>
          <summary><div><strong>{db.label}</strong><span>{db.name}{db.region?` · ${db.region}`:""}</span>{data?.storageFrozen&&<em className={styles.frozenBadge}>Frozen</em>}</div><span>{formatStorage(db.allocatedBytes)}<CaretDown size={14}/></span></summary>
          <div className={styles.partitionBody}>
           <div className={styles.partitionUsage}><span>Stored <strong>{formatStorage(db.usedBytes)}</strong></span><span>Available in partition <strong>{formatStorage(Math.max(0,original-Number(db.usedBytes)))}</strong></span></div>
           <div className={styles.settingRow}><div><label htmlFor={"allocation-"+db.id}>Partition size</label><p>Minimum {minimum} MB based on stored data.</p></div><div className={styles.inputUnit}><input id={"allocation-"+db.id} type="number" min={minimum} max={maximum} step="1" required value={allocations[db.id]??""} onChange={e=>setAllocations({...allocations,[db.id]:e.target.value})}/><span>MB</span></div></div>
          </div>
         </details>;
        })}
        {!loading&&partitions.length===0&&<p className={styles.empty}>No PollyDB partitions yet. Create one from Connect database.</p>}
        <div className={styles.availablePartition}><div><strong>Available space</strong><span>Unallocated account storage</span></div><strong>{budget?formatStorage(budget.availableBytes):"—"}</strong></div>
       </div>
      </details>
      <div className={styles.settingRow}><div><label htmlFor="infra-pool-mode">Connection pooling mode</label><p>The gateway reuses connections automatically. {data?.poolAcquireTimeoutMs!=null&&<>Getting a pooled connection can take up to {data.poolAcquireTimeoutMs/1000} seconds within the request deadline.</>}</p></div><select id="infra-pool-mode" disabled value="managed" onChange={()=>{}}><option value="managed">Application-managed</option></select></div>
      <div className={styles.settingRow}><div><label htmlFor="infra-max-connections">Max pooled connections</label><p>{data?.sharedProviderSlots!=null?"Each connected database shares this limit across all gateways. Idle connections count until closed.":"Maximum per provider database pool on each gateway."} Your {data?.poolPlanName} plan allows up to {data?.poolPlanLimit??"—"} connections per database.</p>{data?.sharedProviderSlots!=null&&<p>Reserved across all databases in this cluster at last check · {data.sharedProviderSlots}</p>}</div><div className={styles.inputUnit}><input id="infra-max-connections" type="number" min={1} max={data?.poolPlanLimit??1} step={1} required value={pool} onChange={e=>setPool(e.target.value)} disabled={data?.poolMaxConnections===undefined||data?.poolPlanLimit===undefined}/><span>conns</span></div></div>
     </div>
    </div>
   </section>
  </fieldset>
  <ActionNotice message={message} title={noticeTone==="success"?"Changes saved":"Could not save infrastructure"} tone={noticeTone}/>
  <footer className={styles.footer}><button type="button" className={styles.secondary} disabled={!changed||busy||loading} onClick={reset}>Reset</button><button type="submit" className={styles.primary} disabled={!changed||busy||loading||!data}>{busy?"Saving…":"Save infrastructure"}</button></footer>
 </form>;
}
export default function InfrastructurePanel(props:Props) {
 const {data,loading,topologyHref,access}=props;
 return <div className={styles.panel}>
  <header className={styles.header}><div><h1>Infrastructure</h1><p>Gateway compute allocation, edge routing, connection pooling and storage quotas.</p></div><Link href={topologyHref}><Globe size={14}/>View topology</Link></header>
  <div className={styles.summary}>
   <div><span>Gateway status</span><strong><Value loading={loading}>{data?access==="paused"?"Paused":"Access enabled":"Unavailable"}</Value></strong><small>Gateway access policy</small></div>
   <div><span>Active compute</span><strong><Value loading={loading}>{data?.computeReady?data.compute?.name:"Unavailable"}</Value></strong><small>Shared infrastructure</small></div>
   <div><span>Edge regions</span><strong>Shared gateway</strong><small>Additional regions unavailable</small></div>
   <div><span>Storage allowance</span><strong><Value loading={loading}>{data?.accountStorage?formatStorage(Number(data.accountStorage.reservedBytes)+Number(data.accountStorage.backupBytes))+" / "+formatStorage(data.accountStorage.limitBytes):"Unavailable"}</Value></strong><small>Shared across all clusters</small></div>
  </div>
  <ResourceEditor key={`${props.clusterId}:${data?.clusterId??""}:${data?"ready":"loading"}`} {...props}/>
 </div>;
}

