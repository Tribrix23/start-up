export type TopologyPoint = { x: number; y: number };
export type PolicySettings = { strategy?: string; key?: string; keyMode?: 'auto'; shards?: number; mode?: string; intervalSeconds?: number; failureThreshold?: number; readWeight?: number; rangeBoundaries?: string; timeInterval?: string };
export function defaultPolicySettings(type: string): PolicySettings {
  switch(type) {
    case 'sharding': return {strategy:'hash',keyMode:'auto',shards:2};
    case 'replication': return {mode:'asynchronous'};
    case 'routing': return {strategy:'read-preferred',readWeight:100};
    case 'resilience': return {mode:'manual',intervalSeconds:30,failureThreshold:3};
    default: return {};
  }
}
export type PortSide='left'|'right';
export type PolicyPorts={source?:PortSide;input?:PortSide;output?:PortSide;targets?:Record<string,PortSide>};
export type TopologyEdge = { id: string; source: string; target: string; targets?: string[]; type: string; name: string; description: string; draft?:boolean; position?: TopologyPoint; ports?:PolicyPorts; settings?: PolicySettings };
export type TopologyGraph = { revision: number; positions: Record<string, TopologyPoint>; edges: TopologyEdge[] };

/** Browser-only designs remain visible without becoming executable policies. */
export type PolicyListEdge = TopologyEdge & {localOnly?: true};
export function mergePolicyDrafts(saved: TopologyEdge[], stored: unknown): PolicyListEdge[] {
  const result: PolicyListEdge[] = saved.map(({...edge}) => edge), ids = new Set(saved.map(edge => edge.id));
  if (!Array.isArray(stored)) return result;
  for (const item of stored) {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id || ids.has(item.id) ||
        !policyTypes.includes(item.type) || typeof item.source !== 'string' || typeof item.target !== 'string' ||
        typeof item.name !== 'string' || typeof item.description !== 'string' ||
        (item.targets !== undefined && (!Array.isArray(item.targets) || !item.targets.every((id: unknown) => typeof id === 'string')))) continue;
    result.push({...item, draft: true, localOnly: true});
    ids.add(item.id);
  }
  return result;
}

export function shardPolicyWorking(item: {
  groupState?: string; importState?: string; movingBuckets?: number;
  repairingRecords?: number; retiredBuckets?: number; publicCleanupBuckets?: number;
}): boolean {
  return !!(
    (item.groupState && item.groupState !== 'active') ||
    (item.importState && !['succeeded', 'failed', 'needs_review'].includes(item.importState)) ||
    item.movingBuckets || item.repairingRecords || item.retiredBuckets || item.publicCleanupBuckets
  );
}
export function policyDatabaseIDs(edge: Pick<TopologyEdge,'source'|'target'|'targets'>):string[] {
  return [...new Set([edge.source,edge.target,...edge.targets??[]].filter(Boolean))];
}
// Keep the existing persisted graph format while presenting sharding as a member set.
export function withShardingMembers(edge:TopologyEdge,members:string[]):TopologyEdge {
  const ids=[...new Set(members.filter(Boolean))];
  const sides={...edge.ports?.targets,...(edge.source?{[edge.source]:edge.ports?.source??'right'}:{})};
  return {...edge,source:ids[0]??'',target:ids[1]??'',targets:ids.slice(1),ports:{...edge.ports,input:ids[0]===edge.source?edge.ports?.input:edge.ports?.output??'right',source:sides[ids[0]],targets:sides},settings:{...edge.settings,shards:Math.max(2,ids.length)}};
}
// Compare editable policy meaning, ignoring object-key order, duplicate target
// encoding, layout coordinates and ports. Used by the editor's no-op save guard.
export function policyConfigurationSignature(edge:TopologyEdge):string {
  const members=policyDatabaseIDs(edge).sort();
  const settings={...defaultPolicySettings(edge.type),...edge.settings};
  if(edge.type==='sharding'){
    settings.strategy??='hash';settings.shards=Math.max(2,members.length);
    if(edge.settings?.keyMode==='auto'){settings.keyMode='auto';delete settings.key;}
    else{delete settings.keyMode;settings.key=edge.settings?.key?.trim()||'id';}
    if(settings.strategy!=='range')delete settings.rangeBoundaries;
    else settings.rangeBoundaries=settings.rangeBoundaries?.split(',').map(value=>value.trim()).join(',');
    if(settings.strategy!=='time')delete settings.timeInterval;
    else settings.timeInterval??='month';
  }
  const ordered=Object.fromEntries(Object.entries(settings).filter(([,value])=>value!==undefined&&value!=='').sort(([a],[b])=>a.localeCompare(b)));
  return JSON.stringify({name:edge.name.trim()||`${edge.type.charAt(0).toUpperCase()+edge.type.slice(1)} policy`,description:(edge.description??'').trim(),type:edge.type,members:edge.type==='sharding'?members:{source:edge.source,targets:[...new Set([edge.target,...edge.targets??[]].filter(Boolean))].sort()},settings:ordered});
}
export function policyTypeLabel(type:string) {
  return type==="routing"||type==="resilience" ? "Availability" : type.charAt(0).toUpperCase()+type.slice(1);
}
export const policyTypes = ['replication', 'sharding', 'routing', 'resilience'] as const;
export function policyConnectionIssue(type: string, adapters: string[]) {
  if (type === 'replication') {
    if (adapters.includes('mongo')) return 'Replication requires PostgreSQL databases.';
    if (adapters.includes('pollybase')) return 'Wait for PollyDB isolation to be ready before replicating tables.';
  } else if (type === 'routing') {
    if(adapters.includes('pollybase'))return 'Wait for PollyDB isolation to be ready before routing reads.';
    if(adapters.includes('mongo'))return 'Read routing requires PostgreSQL databases.';
  } else if (type !== 'sharding' && adapters.some(adapter => adapter === 'pollybase' || adapter === 'pollybase-isolated')) {
    return 'PollyDB supports sharding and asynchronous snapshot replication. This policy requires external databases.';
  }
  return '';
}
export function layoutTopology(ids: string[],edges:TopologyEdge[]=[]): Record<string, TopologyPoint> {
  const incoming=new Map(ids.map(id=>[id,0])),outgoing=new Map(ids.map(id=>[id,new Set<string>()]));
  for(const edge of edges){for(const target of new Set([edge.target,...edge.targets??[]])){if(edge.source!==target&&incoming.has(edge.source)&&incoming.has(target)&&!outgoing.get(edge.source)!.has(target)){outgoing.get(edge.source)!.add(target);incoming.set(target,incoming.get(target)!+1);}}}
  const queue=ids.filter(id=>incoming.get(id)===0).sort((a,b)=>outgoing.get(b)!.size-outgoing.get(a)!.size),order:string[]=[],rank=new Map(ids.map(id=>[id,0]));
  for(let i=0;i<queue.length;i++){const node=queue[i];order.push(node);for(const target of outgoing.get(node)!){rank.set(target,Math.max(rank.get(target)!,rank.get(node)!+1));incoming.set(target,incoming.get(target)!-1);if(incoming.get(target)===0)queue.push(target);}}
  // Cycles remain visible in a separate row; layout never changes graph membership.
  const cyclic=ids.filter(id=>!order.includes(id));
  const layers=new Map<number,string[]>();
  for(const node of order){const level=rank.get(node)!;layers.set(level,[...(layers.get(level)??[]),node]);}
  const result:Record<string,TopologyPoint>={};let tallest=0;
  for(const [level,members] of layers){members.forEach((node,row)=>{result[node]={x:80+level*880,y:80+row*200};});tallest=Math.max(tallest,members.length);}
  cyclic.forEach((node,index)=>{result[node]={x:80+index*880,y:80+tallest*200};});
  return result;
}
export function compatibleAdapters(a: string, b: string) { return (a === 'mongo') === (b === 'mongo'); }

/** Preserve saved cards and place newly registered databases in unoccupied space. */
export function resolveTopologyPositions(ids: string[], edges: TopologyEdge[], saved: Record<string, TopologyPoint> = {}): Record<string, TopologyPoint> {
  const defaults = layoutTopology(ids, edges);
  const result: Record<string, TopologyPoint> = {};
  for (const id of ids) {
    const point = saved[id];
    if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) result[id] = point;
  }
  const occupied = [
    ...Object.values(result),
    ...edges.flatMap(edge => edge.position ? [edge.position] : []),
    ...topologyLinkGeometry(edges, result).map(item => ({ x: item.label.x - 140, y: item.label.y - 55 })),
  ];
  for (const id of ids) {
    if (result[id]) continue;
    const point = { ...defaults[id] };
    while (occupied.some(other => point.x < other.x + 320 && point.x + 320 > other.x && point.y < other.y + 150 && point.y + 150 > other.y)) point.y += 180;
    result[id] = point;
    occupied.push(point);
  }
  return result;
}

/** Separate parallel and reverse links while keeping labels on their curves. */
export function topologyLinkGeometry(edges: TopologyEdge[], positions: Record<string, TopologyPoint>) {
  const groups = new Map<string, TopologyEdge[]>();
  for (const edge of edges) {
    if (!edge.position&&(!positions[edge.source]||!positions[edge.target]))continue;
    const key = [edge.source, edge.target].sort().join(':');
    const group = groups.get(key) ?? [];
    group.push(edge); groups.set(key, group);
  }
  const occupied=Object.values(positions).map(point=>({...point}));
  return [...groups.values()].flatMap(group => group.map((edge,index)=>{
    const a=positions[edge.source],b=positions[edge.target];
    const card=edge.position?{...edge.position}:{x:(a.x+b.x)/2,y:Math.max(a.y,b.y)+180+index*160};
    while(!edge.position&&occupied.some(point=>card.x<point.x+320&&card.x+320>point.x&&card.y<point.y+150&&card.y+150>point.y))card.y+=160;
    occupied.push({...card});
    function segment(from:TopologyPoint,to:TopologyPoint,fromSide:PortSide,toSide:PortSide){const sx=from.x+(fromSide==='right'?280:0),sy=from.y+55,tx=to.x+(toSide==='right'?280:0),ty=to.y+55,bend=Math.max(80,Math.abs(tx-sx)/2);return `M${sx},${sy} C${sx+(fromSide==='right'?bend:-bend)},${sy} ${tx+(toSide==='right'?bend:-bend)},${ty} ${tx},${ty}`;}
    const targets=[...new Set([edge.target,...edge.targets??[]])].filter(id=>positions[id]);
    const segments=[...(a?[segment(a,card,edge.ports?.source??'right',edge.ports?.input??'left')]:[]),...targets.map(id=>segment(card,positions[id],edge.ports?.output??'right',edge.ports?.targets?.[id]??'left'))];
    const segmentNodes=[...(a?[edge.source]:[]),...targets];
    return {edge,path:segments.join(' '),segments,segmentNodes,label:{x:card.x+140,y:card.y+55}};
  }));
}

export function policyConfigurationStatus(edge: TopologyEdge, persisted: boolean, databases: readonly {id: string; adapter: string; pollydbIsolation?: string}[]) {
  if (!persisted) return {label: 'Unsaved draft', detail: 'This design is kept in this browser tab. Save it in Topology to persist the policy.'};
  if (edge.type === 'sharding' && policyDatabaseIDs(edge).some(id => databases.some(db => db.id === id && db.adapter === 'pollybase' && db.pollydbIsolation !== 'ready'))) {
    return {label: 'Saved · Activation blocked', detail: 'The policy configuration is saved. These PollyDB partitions use shared storage, which this sharding runtime does not support. Storage isolation and regional sharding support must be ready before activation.'};
  }
  if (edge.draft && policyDatabaseIDs(edge).length < 2) return {label: 'Saved · Connections incomplete', detail: 'The policy configuration is saved. Connect at least two databases to finish configuration.'};
  if (edge.draft) return {label: 'Saved · Not active', detail: 'The policy configuration is saved, but it is not eligible for runtime activation yet. Review its configuration in Topology.'};
  return {label: 'Saved', detail: 'The policy configuration is saved. Table deployment and runtime status are shown separately.'};
}
