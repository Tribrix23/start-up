"use client";
import { dashboardFetch } from "@/lib/dashboard/dashboard-fetch";

import useCanvasWheel,{zoomCanvas} from "./use-canvas-wheel";
import { useCallback, useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import WorkspaceLaunch from '../auth/workspace-launch';
import Link from 'next/link';
import Image from 'next/image';
import {Toaster} from "sonner";
import {toast} from "@/lib/notifications/toast";
import { ArrowsOut, MagicWand, Plus, X } from '@phosphor-icons/react';
import { databaseProviderLabels, type RegisteredDatabase } from '@/lib/clusters/database-overview';
import { compatibleAdapters, policyConnectionIssue, defaultPolicySettings, policyConfigurationSignature, policyConfigurationStatus, layoutTopology, resolveTopologyPositions, policyTypes, policyTypeLabel, topologyLinkGeometry, policyDatabaseIDs, withShardingMembers, type TopologyGraph, type TopologyEdge, type PortSide } from '@/lib/clusters/topology';
import DatabaseProviderIcon from './database-provider-icon';
import TopologyIcon from './topology-icon';
import { TopologyToolIcon, useTopologyCursors } from './topology-tool-icon';
import NavigationIcon from './navigation-icon';
import motion from './navigation-motion.module.css';
import { WorkspaceDock } from './workspace-dock';
import TopologyMinimap from './topology-minimap';
import { MigrationSpinner } from './migration-progress';
import { shardPolicyWorking } from '@/lib/clusters/topology';
import styles from './workspace-topology.module.css';

type PolicyLocks = Record<string, 'busy' | 'live' | 'replication' | 'stopping'>;

function editLockMessage(state: PolicyLocks[string] | undefined) {
  if (state === 'busy') return 'Wait for migration, rebalancing or cleanup to finish before changing this policy.';
  if (state === 'replication') return 'Stop replication and wait for cleanup before changing this policy.';
  if (state === 'stopping') return 'Finish deleting this policy before making changes.';
  return '';
}

// Dashboard and API releases can roll out separately. Older topology responses
// have no lock metadata, so consult the existing runtime endpoints.
async function legacyPolicyLocks(clusterId:string, edges:TopologyEdge[], signal:AbortSignal) {
  const locks:PolicyLocks = {};
  for (const kind of ['sharding','replication'] as const) {
    if (!edges.some(edge=>edge.type===kind && !edge.draft)) continue;
    const response=await dashboardFetch(`/api/clusters/${clusterId}/${kind}`,{cache:'no-store',signal});
    if (!response.ok) throw Error('Could not verify policy status. Refresh before editing.');
    const data=await response.json();
    if(kind==='sharding'){
      for (const item of data.collections) {
        if(locks[item.policyId]!=='busy') locks[item.policyId]=shardPolicyWorking(item)?'busy':'live';
      }
    }else{
      for (const job of data.jobs) if(job.state!=='stopped') locks[job.policyId]='replication';
    }
  }
  return locks;
}

export default function WorkspaceTopology({ clusterId, databases, databasesHref, policiesHref }: { clusterId: string; databases: RegisteredDatabase[] | null; databasesHref: string; policiesHref: string }) {
  const [launchComplete,setLaunchComplete]=useState(false);
  const finishLaunch=useCallback(()=>setLaunchComplete(true),[]);
  const [graph, setGraph] = useState<TopologyGraph | null>(null);
  const [error, setError] = useState('');
  const [saveNotice,setSaveNotice]=useState('');
  const notificationId=`topology-policy-${clusterId}`;
  useEffect(()=>()=>{toast.dismiss(`${notificationId}-saved`);toast.dismiss(`${notificationId}-deleted`);toast.dismiss(`${notificationId}-error`);},[notificationId]);
  useEffect(()=>{
    if(!error){toast.dismiss(`${notificationId}-error`);return;}
    toast.error('Topology needs attention',{id:`${notificationId}-error`,toasterId:notificationId,description:error,duration:Infinity,action:{label:'Reload topology',onClick:()=>window.location.reload()}});
  },[error,notificationId]);
  const [tool,setTool]=useState<'cursor'|'hand'|'scissors'|'trash'>('cursor');
  const [deleteName,setDeleteName]=useState('');
  const pan=useRef<{pointer:number;x:number;y:number;left:number;top:number}|null>(null);
  const [panning,setPanning]=useState(false);
  const [scale,setScale]=useState(1);
  const [camera,setCamera]=useState({x:0,y:0});
  const cameraRef=useRef(camera);
  const zoomScale=useRef(scale);
  useEffect(()=>{zoomScale.current=scale},[scale]);
  const moveCamera=useCallback((next:{x:number;y:number})=>{cameraRef.current=next;setCamera(next);},[]);
  const cursorStyles = useTopologyCursors();
  const [snip,setSnip]=useState(0);
  useEffect(() => {
    if (!snip) return;
    const timer = window.setTimeout(() => setSnip(0), 180);
    return () => window.clearTimeout(timer);
  }, [snip]);

  const saved=useRef<TopologyGraph|null>(null);
  const [saving, setSaving] = useState(false);
  const [keyboardSource, setKeyboardSource] = useState('');
  const [policyLocks,setPolicyLocks]=useState<PolicyLocks|null>(null);
  function editBlock(edge:TopologyEdge){
    if(isLocalPolicy(edge.id))return '';
    if(!policyLocks)return 'Checking policy status…';
    return editLockMessage(policyLocks[edge.id]);
  }
  const [removingEdge,setRemovingEdge]=useState<TopologyEdge|null>(null);
  const removalDialog=useRef<HTMLDialogElement>(null);
  const [removalError,setRemovalError]=useState('');
  const [removalBlocked,setRemovalBlocked]=useState(false);
  const [removalLive,setRemovalLive]=useState(false);
  const [checkingRemoval,setCheckingRemoval]=useState(false);
  const [editing, setEditing] = useState<TopologyEdge | null>(null);
  const [editorDatabaseIDs, setEditorDatabaseIDs] = useState<string[]>([]);
  const [pending, setPending] = useState<TopologyEdge[]>([]);
  const [draftsLoaded,setDraftsLoaded]=useState<string|null>(null);
  useEffect(()=>{const frame=requestAnimationFrame(()=>{try{const stored=JSON.parse(sessionStorage.getItem(`pollybase-topology-drafts:${clusterId}`)??'[]');setPending(Array.isArray(stored)?stored:[]);}catch{setPending([]);}setDraftsLoaded(clusterId);});return()=>cancelAnimationFrame(frame);},[clusterId]);
  useEffect(()=>{if(draftsLoaded!==clusterId)return;try{sessionStorage.setItem(`pollybase-topology-drafts:${clusterId}`,JSON.stringify(pending));}catch{/* Drafts remain in memory if tab storage is unavailable. */}},[clusterId,draftsLoaded,pending]);
  const [connection, setConnection] = useState<{ source: string; sourceSide:PortSide; x: number; y: number; target: string | null } | null>(null);
  const linkCleanup = useRef<(() => void) | null>(null);
  const markerId = useId().replace(/:/g, '');
  const viewport = useRef<HTMLDivElement>(null);
  useCanvasWheel(viewport,(delta,point)=>{const next=zoomCanvas({...cameraRef.current,scale:zoomScale.current},point,delta,.1,1.5);zoomScale.current=next.scale;setScale(next.scale);moveCamera({x:next.x,y:next.y});});

  const fittedCluster = useRef<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const editorContent = useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const panel=dialog.current,content=editorContent.current;
    const header=panel?.querySelector<HTMLElement>(':scope > header');
    const body=content?.parentElement;
    if(!panel||!content||!header||!body)return;
    let resizeFrame=0,readyFrame=0;
    const reset=()=>{
      cancelAnimationFrame(resizeFrame);cancelAnimationFrame(readyFrame);
      resizeFrame=0;readyFrame=0;
      panel.style.removeProperty('height');delete panel.dataset.sized;
    };
    const resize=()=>{
      resizeFrame=0;
      if(!panel.open)return;
      const inset=getComputedStyle(body),frame=getComputedStyle(panel);
      const natural=header.offsetHeight+content.offsetHeight+parseFloat(inset.paddingTop)+parseFloat(inset.paddingBottom)+parseFloat(frame.borderTopWidth)+parseFloat(frame.borderBottomWidth);
      const limit=parseFloat(frame.maxHeight)||window.innerHeight*.9;
      panel.style.height=Math.min(natural,limit)+'px';
      if(!panel.dataset.sized){
        cancelAnimationFrame(readyFrame);
        readyFrame=requestAnimationFrame(()=>{if(panel.open)panel.dataset.sized='true'});
      }
    };
    const schedule=()=>{if(!resizeFrame)resizeFrame=requestAnimationFrame(resize)};
    const observer=new ResizeObserver(schedule);
    observer.observe(content);observer.observe(header);
    const visibility=new MutationObserver(()=>{if(panel.open)schedule();else reset()});
    visibility.observe(panel,{attributes:true,attributeFilter:['open']});
    window.addEventListener('resize',schedule);
    return()=>{observer.disconnect();visibility.disconnect();window.removeEventListener('resize',schedule);reset()};
  },[]);

  const latest = useRef<TopologyGraph | null>(null);
  const busy = useRef(false);
  const drag = useRef<{ id: string; pointer: number; x: number; y: number; left: number; top: number; scrollX: number; scrollY: number } | null>(null);
  const policyDrag=useRef<{id:string;pointer:number;x:number;y:number;left:number;top:number;cameraX:number;cameraY:number;pending:boolean}|null>(null);
  const suppressPolicyClick=useRef(false);
  const nodes = databases ?? [];
  const defaults = layoutTopology(nodes.map(node => node.id),graph?.edges??[]);
  const positions = resolveTopologyPositions(nodes.map(node => node.id), [...graph?.edges??[], ...pending], graph?.positions);
  const nodeMembership = `${clusterId}:${nodes.map(node=>node.id).sort().join(',')}`;
  const ready = databases !== null && graph !== null;
  const width = Math.max(1400, ...Object.values(positions).map(point => point.x + 400));
  const height = Math.max(900, ...Object.values(positions).map(point => point.y + 300));
  const visibleEdges = [...(graph?.edges ?? []), ...pending.filter(edge => !graph?.edges.some(saved => saved.id === edge.id))];
  const routedEdges = topologyLinkGeometry(visibleEdges, positions);
  const anchors={...positions,...Object.fromEntries(routedEdges.map(item=>[item.edge.id,{x:item.label.x-140,y:item.label.y-55}])),...Object.fromEntries(visibleEdges.filter(edge=>edge.position).map(edge=>[edge.id,edge.position!]))};
  useEffect(() => () => linkCleanup.current?.(), []);
  function update(next: TopologyGraph) { latest.current = next; setGraph(next); }
  useEffect(() => {
    const controller = new AbortController();let loading=false;
    async function load(){
      if(loading||controller.signal.aborted||document.hidden||busy.current||drag.current||policyDrag.current||linkCleanup.current||latest.current!==saved.current)return;
      loading=true;
      try{
        const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(20000)]);
        const response=await dashboardFetch(`/api/clusters/${clusterId}/topology?includeLocks=1`,{cache:'no-store',signal});
        const {policyLocks:locks,...data}=await response.json();
        if(!response.ok)throw Error(data.error||'Could not load topology.');
        const states=locks??await legacyPolicyLocks(clusterId,data.edges,signal);
        if(controller.signal.aborted||busy.current||data.revision<(saved.current?.revision??0))return;
        setPolicyLocks(states);
        if(!drag.current&&!policyDrag.current&&!dialog.current?.open&&!removalDialog.current?.open&&latest.current===saved.current){
          latest.current=data;saved.current=data;setGraph(data);setError('');
        }
      }catch(reason){if(!controller.signal.aborted){setPolicyLocks(null);setError((reason as Error).message);}}finally{loading=false;}
    }
    void load();const timer=setInterval(()=>void load(),5000),resume=()=>void load();
    window.addEventListener('focus',resume);document.addEventListener('visibilitychange',resume);window.addEventListener('online',resume);
    return()=>{controller.abort();clearInterval(timer);window.removeEventListener('focus',resume);document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume);};
  }, [clusterId]);
  async function save(next: TopologyGraph) {
    if (busy.current) return false;
    busy.current = true; setSaving(true); setError('');
    const previous = saved.current;
    update(next);
    try {
      const response = await dashboardFetch(`/api/clusters/${clusterId}/topology`, { method: 'PUT', signal: AbortSignal.timeout(20000), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || 'Could not save topology.');
      saved.current=data; update(data); return true;
    } catch (reason) { if (previous) update(previous); setError((reason as Error).message); return false; }
    finally { busy.current = false; setSaving(false); }
  }
  function movePolicy(id:string,point:{x:number;y:number},unsaved:boolean){
    if(unsaved)setPending(current=>current.map(edge=>edge.id===id?{...edge,position:point}:edge));
    else if(latest.current)update({...latest.current,edges:latest.current.edges.map(edge=>edge.id===id?{...edge,position:point}:edge)});
  }
  async function finishPolicyDrag(event:ReactPointerEvent<HTMLElement>){
    const current=policyDrag.current;if(!current||current.pointer!==event.pointerId)return;
    policyDrag.current=null;
    if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
    if(suppressPolicyClick.current&&!current.pending&&latest.current)await save(latest.current);
  }
  useEffect(()=>{if(removingEdge&&!removalDialog.current?.open)removalDialog.current?.showModal();},[removingEdge]);
  async function requestPolicyDeletion(edge:TopologyEdge){
    if(busy.current||removalDialog.current?.open)return;
    const blocked=editBlock(edge);
    if(blocked&&policyLocks?.[edge.id]!=='stopping'){setError(blocked);return;}

    setRemovingEdge(edge);setDeleteName('');setRemovalError('');setRemovalBlocked(false);setRemovalLive(false);
    const needsCheck=edge.type==='sharding'&&!isLocalPolicy(edge.id);
    setCheckingRemoval(needsCheck);
    if(needsCheck){try{
      const response=await dashboardFetch(`/api/clusters/${clusterId}/sharding`,{cache:'no-store',signal:AbortSignal.timeout(20000)});
      if(!response.ok)throw Error('Could not verify policy status. Close this dialog and try again.');
      const data:{supportsTableRelease?:boolean;collections:{policyId:string;table?:unknown;importState?:string;groupState?:string}[]}=await response.json();
      const collections=data.collections.filter(item=>item.policyId===edge.id);
      setRemovalLive(collections.length>0);
      // The dashboard and Go API deploy independently. Older APIs remove the
      // edge without restoring the source or releasing the database guards.
      const tables=collections.filter(item=>item.table);
      if(tables.length && data.supportsTableRelease!==true){
        throw Error('This server needs an update before it can restore direct SQL. The policy is still in place.');
      }
      if(tables.some(item=>item.importState!=='succeeded'||(item.groupState && item.groupState!=='active'))){
        throw Error('Wait for the table migration to finish or resume it in Policies before deleting this policy.');
      }
    }catch(reason){setRemovalError((reason as Error).message);setRemovalBlocked(true);}finally{setCheckingRemoval(false);}}
  }
  async function confirmRemoval(){
    if(!removingEdge||saving||checkingRemoval||removalBlocked||deleteBlocked||deleteName!==(removingEdge.name||'Policy'))return;
    if(isLocalPolicy(removingEdge.id))setPending(current=>current.filter(edge=>edge.id!==removingEdge.id));
    else {
      if(!graph||busy.current)return;busy.current=true;setSaving(true);
      try{const response=await dashboardFetch(`/api/clusters/${clusterId}/topology/policies/${removingEdge.id}`,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:deleteName,revision:graph.revision}),signal:AbortSignal.timeout(82000)});const data=await response.json();if(!response.ok)throw Error(data.error||'Could not stop and delete policy.');saved.current=data;update(data);}
      catch(reason){setRemovalError((reason as Error).message);return;}finally{busy.current=false;setSaving(false);}
    }
    removalDialog.current?.close();if(editing?.id===removingEdge.id){dialog.current?.close();setEditing(null);}setRemovingEdge(null);
    toast.success('Deleted Successfully',{id:`${notificationId}-deleted`,toasterId:notificationId,description:removingEdge.name||'Policy'});
  }
  async function cutConnection(edge:TopologyEdge,nodeId:string){
    if(busy.current)return;
    const blocked=editBlock(edge);
    if(blocked){setError(blocked);return;}
    const unsaved=isLocalPolicy(edge.id);
    if(!unsaved&&edge.type==='sharding'){
      try{const response=await dashboardFetch(`/api/clusters/${clusterId}/sharding`,{cache:'no-store',signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error('Could not verify policy status.');const data=await response.json();if(data.collections.some((item:{policyId:string})=>item.policyId===edge.id)){setError('This policy is live. Its connections cannot be cut. Use trash to stop and delete the policy.');return;}}
      catch(reason){setError((reason as Error).message);return;}
    }
    const routed=routedEdges.find(item=>item.edge.id===edge.id),position=edge.position??(routed?{x:routed.label.x-140,y:routed.label.y-55}:{x:80,y:80});
    const next=edge.type==='sharding'?withShardingMembers({...edge,position},policyDatabaseIDs(edge).filter(id=>id!==nodeId)):{...edge,position,...(edge.source===nodeId?{source:''}:{target:edge.target===nodeId?(edge.targets??[]).find(id=>id!==nodeId)??'':edge.target,targets:(edge.targets??[]).filter(id=>id!==nodeId)})};
    next.draft=!next.source||!next.target;setSnip(value=>value+1);
    if(unsaved)setPending(current=>current.map(item=>item.id===edge.id?next:item));else if(graph)await save({...graph,edges:graph.edges.map(item=>item.id===edge.id?next:item)});
  }
  function isLocalPolicy(id:string){return pending.some(edge=>edge.id===id)&&!graph?.edges.some(edge=>edge.id===id);}
  function policyAdapter(node: (typeof nodes)[number]) {
    return node.adapter === 'pollybase' && node.pollydbIsolation === 'ready' ? 'pollybase-isolated' : node.adapter;
  }
  function connectionIssue(edge: TopologyEdge, type = edge.type) {
    const ids = policyDatabaseIDs(edge);
    return policyConnectionIssue(type, nodes.filter(node => ids.includes(node.id)).map(policyAdapter));
  }
  function openEditor(edge: TopologyEdge) {
    if (busy.current) return;
    setEditorDatabaseIDs([...new Set([edge.source,edge.target,...edge.targets??[]].filter(Boolean))]);
    const duplicate = graph?.edges.some(item => item.id !== edge.id && item.source === edge.source && item.target === edge.target && item.type === edge.type);
    const type = duplicate ? policyTypes.find(type => !connectionIssue(edge,type) && !graph?.edges.some(item => item.id !== edge.id && item.source === edge.source && item.target === edge.target && item.type === type)) : edge.type;
    setError(''); setSaveNotice(''); setEditing(type && type !== edge.type ? {...edge,type,settings:defaultPolicySettings(type)} : edge); dialog.current?.showModal();
  }
  async function addLink(source:string,target:string,fromSide:PortSide='right',toSide:PortSide='left'){
    if(source===target||busy.current)return;
    const from=nodes.find(node=>node.id===source),to=nodes.find(node=>node.id===target);
    const policy=visibleEdges.find(edge=>edge.id===(from?target:source));
    if(policy&&(from||to)){
      const blocked=editBlock(policy);
      if(blocked){setKeyboardSource('');setError(blocked);return;}
      const existing=graph?.edges.some(edge=>edge.id===policy.id);
      let next:TopologyEdge;
      if(policy.type==='sharding'){
        const member=(from??to)!,ids=policyDatabaseIDs(policy);
        next=withShardingMembers(policy,[...ids,member.id]);
        const side=from?fromSide:toSide,policySide=from?toSide:fromSide;
        next.ports=member.id===next.source?{...next.ports,source:side,input:policySide}:{...next.ports,output:policySide,targets:{...next.ports?.targets,[member.id]:side}};
      }else next=from?{...policy,source:from.id,ports:{...policy.ports,source:fromSide,input:toSide}}:{...policy,ports:{...policy.ports,output:fromSide,targets:{...policy.ports?.targets,[to!.id]:toSide}},target:policy.target||to!.id,targets:[...new Set([policy.target,...policy.targets??[],to!.id].filter(Boolean))]};
      const attached=[...new Set([next.source,next.target,...next.targets??[]].filter(Boolean))];
      const engines=attached.map(id=>nodes.find(node=>node.id===id)).filter(Boolean);
      if(engines.some(node=>node&&!compatibleAdapters(node.adapter,engines[0]!.adapter))||[next.target,...next.targets??[]].includes(next.source)){setError('Connect distinct databases with compatible engines.');return;}
      const issue = connectionIssue(next);
      if(issue){setError(issue);return;}
      if(next.type==='replication' && next.settings?.mode==='synchronous' && engines.some(node=>node?.adapter==='pollybase')){setError('Switch to asynchronous replication before adding PollyDB.');return;}
      if(next.type==='sharding')next.settings={...next.settings,shards:Math.max(2,attached.length)};
      if(existing&&graph){if(!await save({...graph,edges:graph.edges.map(edge=>edge.id===next.id?next:edge)}))return;}
      else setPending(current=>current.map(edge=>edge.id===next.id?next:edge));
      setKeyboardSource('');setError('');return;
    }
    if(!from||!to)return;
    if(!compatibleAdapters(from.adapter,to.adapter)){setError('Connect databases with compatible engines.');return;}
    const type=policyTypes.find(type=>!policyConnectionIssue(type,[policyAdapter(from),policyAdapter(to)])&&!graph?.edges.some(edge=>edge.source===source&&edge.target===target&&edge.type===type));
    if(!type){setError('These databases already share every supported policy type. Manage their tables in Policies.');return;}
    setPending(current=>[...current,{id:crypto.randomUUID(),source,target,type,name:'',description:'',settings:defaultPolicySettings(type)}]);setKeyboardSource('');setError('');
  }
  function startLink(event: ReactPointerEvent<HTMLButtonElement>, nodeId: string, sourceSide:PortSide='right') {
    if (event.button !== 0 || busy.current || !ready) return;
    event.preventDefault(); event.stopPropagation();
    linkCleanup.current?.(); setError('');
    const pointer = event.pointerId;
    let x = event.clientX, y = event.clientY, frame = 0;
    const hit = () => document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-topology-node]')?.dataset.topologyNode ?? null;
    const point = () => {
      const view = viewport.current!;
      const bounds = view.getBoundingClientRect();
      return { source: nodeId, sourceSide, x: (x - bounds.left - cameraRef.current.x) / scale, y: (y - bounds.top - cameraRef.current.y) / scale, target: hit() };
    };
    const move = (next: PointerEvent) => { if (next.pointerId === pointer) { x = next.clientX; y = next.clientY; } };
    const cleanup = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', escape);
      window.removeEventListener('blur', cancel);
      linkCleanup.current = null;
    };
    const cancel = () => { cleanup(); setConnection(null); };
    const escape = (next: KeyboardEvent) => { if (next.key === 'Escape') { next.preventDefault(); cancel(); } };
    const finish = (next: PointerEvent) => {
      if (next.pointerId !== pointer) return;
      x = next.clientX; y = next.clientY;
      const targetId = hit();const hitElement=document.elementFromPoint(x,y),port=hitElement?.closest<HTMLElement>('[data-port-side]'),card=hitElement?.closest<HTMLElement>('[data-topology-node]'),rect=card?.getBoundingClientRect();const targetSide:PortSide=port?.dataset.portSide==='right'?'right':port?.dataset.portSide==='left'?'left':rect&&x>rect.left+rect.width/2?'right':'left';cancel();
      if (!targetId || targetId === nodeId) return;
      void addLink(nodeId, targetId,sourceSide,targetSide);
    };
    const tick = () => {
      const view = viewport.current;
      if (!view) { cancel(); return; }
      const bounds = view.getBoundingClientRect();
      if (x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom) {
        const dx=x>bounds.right-48?-12:x<bounds.left+48?12:0,dy=y>bounds.bottom-48?-12:y<bounds.top+48?12:0;
        if(dx||dy)moveCamera({x:cameraRef.current.x+dx,y:cameraRef.current.y+dy});
      }
      const next = point();
      setConnection(current => current?.x === next.x && current.y === next.y && current.target === next.target ? current : next);
      frame = requestAnimationFrame(tick);
    };
    linkCleanup.current = cleanup;
    setConnection(point());
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', escape);
    window.addEventListener('blur', cancel);
    frame = requestAnimationFrame(tick);
  }
  function fit(nextPositions=positions,nextEdges=visibleEdges,focus=true) {
    const view = viewport.current;
    if (!view || !nodes.length) return;
    const points = [...nodes.map(node => nextPositions[node.id]),...topologyLinkGeometry(nextEdges,nextPositions).map(item=>({x:item.label.x-140,y:item.label.y-55}))];
    const minX=Math.min(...points.map(p=>p.x)),minY=Math.min(...points.map(p=>p.y));
    const nextScale=Math.max(.01,Math.min(1,Math.max(1,view.clientWidth-100)/(Math.max(...points.map(p=>p.x))-minX+280),Math.max(1,view.clientHeight-100)/(Math.max(...points.map(p=>p.y))-minY+110)));
    setScale(nextScale);
    moveCamera({x:(view.clientWidth-(Math.max(...points.map(p=>p.x))-minX+280)*nextScale)/2-minX*nextScale,y:(view.clientHeight-(Math.max(...points.map(p=>p.y))-minY+110)*nextScale)/2-minY*nextScale});
    if(focus)view.focus({preventScroll:true});
  }
  const fitOnEntry=useEffectEvent(()=>fit(undefined,undefined,false));
  useEffect(()=>{
    if(!ready||draftsLoaded!==clusterId||fittedCluster.current===nodeMembership)return;
    const frame=requestAnimationFrame(()=>{if(!viewport.current?.clientWidth||!viewport.current?.clientHeight)return;fitOnEntry();fittedCluster.current=nodeMembership;});
    return()=>cancelAnimationFrame(frame);
  },[ready,draftsLoaded,clusterId,nodeMembership]);
  function selectTool(next:typeof tool){
    linkCleanup.current?.();setKeyboardSource('');pan.current=null;setPanning(false);
    setSnip(0);
    setTool(next);
  }
  const savedPolicy=graph?.edges.find(edge=>edge.id===editing?.id);
  const editorBlock=savedPolicy?editBlock(savedPolicy):'';
  const livePolicy=!!savedPolicy&&policyLocks?.[savedPolicy.id]==='live';
  const lockedPolicy=!!editorBlock||livePolicy;
  const deleteBlocked=removingEdge&&policyLocks?.[removingEdge.id]!=='stopping'?editBlock(removingEdge):'';
  const wiredPolicy=visibleEdges.find(edge=>edge.id===editing?.id);
  const managedPlan=editing?.type==='sharding'&&policyDatabaseIDs(wiredPolicy??editing).some(id=>nodes.some(node=>node.id===id&&node.adapter==='pollybase'&&node.pollydbIsolation!=='ready'));
  const editedDefinition=editing?.type==='sharding'?withShardingMembers(editing,policyDatabaseIDs(wiredPolicy??editing)):editing;
  const policyIssue=editedDefinition ? connectionIssue(editedDefinition) : '';
  const unavailableTypes=editing ? policyTypes.filter(type=>type!=="resilience"||editing?.type==="resilience").flatMap(type=>{
    const reason=connectionIssue(editing,type) || (graph?.edges.some(edge=>edge.id!==editing.id&&edge.source===editing.source&&edge.target===editing.target&&edge.type===type) ? "A policy of this type already connects these databases." : "");
    return reason ? [{type,reason}] : [];
  }) : [];
  const replicationIssue=editedDefinition ? connectionIssue(editedDefinition,'replication') : '';
  const snapshotReplication=editing?.type==='replication' && nodes.some(node=>node.adapter==='pollybase' && policyDatabaseIDs(editing).includes(node.id));
  const replicaTraffic=Math.max(0,Math.min(100,editing?.settings?.readWeight??100));
  const policyChanged=!!editedDefinition&&(!savedPolicy||!!savedPolicy.draft&&!managedPlan&&policyDatabaseIDs(editedDefinition).length>=2||policyConfigurationSignature(editedDefinition)!==policyConfigurationSignature(savedPolicy));
  const attachedIDs=[...new Set([...editorDatabaseIDs,wiredPolicy?.source,wiredPolicy?.target,...wiredPolicy?.targets??[],savedPolicy?.source,savedPolicy?.target,...savedPolicy?.targets??[],editing?.source,editing?.target,...editing?.targets??[]].filter((id):id is string=>!!id))];
  const attachedDatabases=nodes.filter(node=>attachedIDs.includes(node.id));
  function chooseSource(source:string){setEditing(current=>{if(!current)return current;const targets=attachedIDs.filter(id=>id!==source);return {...current,source,target:targets[0]??'',targets,ports:{...current.ports,source:current.ports?.targets?.[source]??'right'}};});}
  function chooseTarget(target:string,selected:boolean){setEditing(current=>{if(!current)return current;const targets=[...new Set([current.target,...current.targets??[]].filter(Boolean))].filter(id=>id!==target);if(selected)targets.push(target);return {...current,target:targets[0]??'',targets};});}
  function patchSettings(patch:Record<string,string|number>){setEditing(value=>value&&({...value,settings:{...value.settings,...patch}}));}
  const actions = <>
    <button type="button" className={styles.primary} disabled={!ready||saving} onClick={()=>{const view=viewport.current;const center={x:((view?.clientWidth??800)/2-cameraRef.current.x)/scale-140,y:((view?.clientHeight??600)/2-cameraRef.current.y)/scale-55};const edge:TopologyEdge={id:crypto.randomUUID(),source:'',target:'',type:'sharding',draft:true,name:'Policy',description:'',position:center,settings:defaultPolicySettings('sharding')};setPending(current=>[...current,edge]);setTool('cursor');setError('');}}><Plus size={16}/>Add policies</button>
    <button disabled={!ready || !nodes.length} onClick={()=>fit()}><ArrowsOut size={16} />Fit view</button>
    <button disabled={!ready || !nodes.length || saving} onClick={async () => {if(graph){const edges=graph.edges.map(({position,...edge})=>{if(edge.draft)return {...edge,position:position??{x:80,y:80}};return edge;});if(await save({ ...graph,edges,positions: defaults }))fit(defaults,edges);}}}><MagicWand size={16} />Auto-layout</button>
    <Link className={motion.trigger} data-icon-motion="policies" href={policiesHref}><NavigationIcon name="policies" size={16} />Policies</Link>
  </>;
  const nodeCount = nodes.length + visibleEdges.length;
  const edgeCount = routedEdges.reduce((total, item) => total + (item.path.match(/M/g)?.length ?? 0), 0);
  return <div className={styles.workspace} onKeyDown={event => { if (event.key === "Escape") selectTool('cursor'); }}>
    {!launchComplete&&<WorkspaceLaunch ready={ready||!!error} onComplete={finishLaunch}/>}
    <header className={styles.toolbar}>
      <div className={styles.title}><h1>Topology</h1><span>{ready ? `${nodeCount} ${nodeCount === 1 ? 'node' : 'nodes'} · ${edgeCount} ${edgeCount === 1 ? 'edge' : 'edges'}` : 'Loading topology…'}</span><small aria-live="polite">{saving ? 'Saving…' : error ? 'Needs attention' : pending.length ? `${pending.length} unsaved ${pending.length === 1 ? 'link' : 'links'}` : connection ? 'Drawing link…' : ready ? graph.edges.some(edge=>edge.draft) ? 'Saved · includes inactive policies' : 'Saved' : ''}</small></div>
      <div className={styles.actions}>{actions}</div>
      <WorkspaceDock>{actions}</WorkspaceDock>
    </header>
    <div className={styles.split}>
      <Toaster id={notificationId} className={styles.saveToaster} position="top-right" duration={3600} visibleToasts={1} closeButton swipeDirections={[]} toastOptions={{unstyled:true,classNames:{toast:styles.saveToast,title:styles.saveToastTitle,description:styles.saveToastDescription,closeButton:styles.saveToastClose}}}/>
      <div className={styles.toolDock} role="toolbar" aria-label="Topology tools" aria-orientation="vertical">
        {([
          {id:'cursor',label:'Select and edit'},
          {id:'hand',label:'Pan canvas'},
          {id:'scissors',label:'Cut connection'},
          {id:'trash',label:'Delete policy'},
        ] as const).map(item => (
          <button key={item.id} type="button" title={item.label} aria-label={item.label}
            aria-pressed={tool===item.id} onClick={()=>selectTool(item.id)}>
            <TopologyToolIcon tool={item.id}/>
          </button>
        ))}
      </div>
      {ready&&nodes.length>0&&<TopologyMinimap viewport={viewport} camera={camera} scale={scale} onNavigate={moveCamera} nodes={[...nodes.map(node=>({id:node.id,name:node.name,...positions[node.id],policy:false})),...visibleEdges.map((edge,index)=>({id:edge.id,name:edge.name||'Policy',...(anchors[edge.id]??{x:80+(index%3)*340,y:120+Math.floor(index/3)*160}),policy:true}))]} paths={routedEdges.flatMap(item=>item.segments)}/>}
      <aside className={styles.palette} aria-label="Topology node palette">
        <div className={styles.paletteTitle}><h2>Connected nodes</h2><span>{ready ? nodes.length : '…'}</span></div>
        <ul>{nodes.map(node => <li key={node.id}><DatabaseProviderIcon adapter={node.adapter} /><div><strong>{node.name}</strong><span>{databaseProviderLabels[node.adapter]}</span></div></li>)}</ul>
        <p className={styles.linkHelp}>Connect a database and a policy using their circles. Sharding links have no direction. Click a policy card to configure it. For keyboard linking, select a right circle, then a left circle.</p>
        {keyboardSource && <p role="status">Select the input dot on another database. Press Escape to cancel.</p>}
      </aside>
      {!ready ? <section className={styles.canvas} aria-busy="true" aria-label="Loading topology"><div className={styles.loading}>Loading connected databases and saved topology…</div></section> : !nodes.length ? <section className={styles.canvas}><div className={styles.empty}><span className={styles.icon}><TopologyIcon /></span><h2>Empty topology canvas</h2><p>Connect a database to place it on the canvas.</p><Link className={styles.primary} href={databasesHref}>Connect database</Link></div></section> : <div ref={viewport} className={`${styles.canvas} ${styles.viewport} ${tool==='hand'?styles.panCanvas:tool==='scissors'?styles.cutCanvas:tool==='trash'?styles.trashCanvas:''}`} data-snipping={snip>0} data-panning={panning} tabIndex={0} onDoubleClick={event=>event.preventDefault()} onContextMenu={event=>{if(tool==='scissors')event.preventDefault();}}
        onPointerDownCapture={event=>{if(tool!=='hand'||event.button!==0)return;event.preventDefault();event.stopPropagation();pan.current={pointer:event.pointerId,x:event.clientX,y:event.clientY,left:cameraRef.current.x,top:cameraRef.current.y};event.currentTarget.setPointerCapture(event.pointerId);setPanning(true);}}
        onPointerMove={event=>{const point=pan.current;if(!point||point.pointer!==event.pointerId)return;moveCamera({x:point.left+event.clientX-point.x,y:point.top+event.clientY-point.y});}}
        onPointerUp={event=>{if(pan.current?.pointer!==event.pointerId)return;pan.current=null;setPanning(false);event.currentTarget.releasePointerCapture(event.pointerId);}}
        onPointerCancel={()=>{pan.current=null;setPanning(false);}}
        onLostPointerCapture={()=>{pan.current=null;setPanning(false);}}
        style={{...cursorStyles,backgroundPosition:`${camera.x}px ${camera.y}px`}} aria-label="Topology canvas. Pan to explore; use arrow keys on a database to move it.">
        <div className={styles.world}><div className={styles.stage} style={{ width, height, transform:`translate(${camera.x}px,${camera.y}px) scale(${scale})`,transformOrigin:"top left" }}>
          <svg className={styles.edges} width={width} height={height} aria-hidden="true"><defs><marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#7367ed" /></marker></defs>{routedEdges.filter(({edge})=>!editBlock(edge)).flatMap(({edge,segments}) => segments.map((path,index)=><path key={`${edge.id}-${index}`} d={path} fill="none" stroke="#7367ed" strokeWidth="2" markerEnd={edge.type==='sharding'?undefined:`url(#${markerId})`} />))}{connection && anchors[connection.source] && <path markerEnd={visibleEdges.find(edge=>edge.id===connection.source||edge.id===connection.target)?.type==='sharding'?undefined:`url(#${markerId})`} className={styles.drawingLine} d={`M${anchors[connection.source].x + (connection.sourceSide==='right'?280:0)},${anchors[connection.source].y + 55} C${anchors[connection.source].x + (connection.sourceSide==='right'?360:-80)},${anchors[connection.source].y + 55} ${connection.x+(connection.x<anchors[connection.source].x+(connection.sourceSide==='right'?280:0)?80:-80)},${connection.y} ${connection.x},${connection.y}`} />}{tool==='scissors'&&routedEdges.flatMap(({edge,segments,segmentNodes})=>segments.map((path,index)=><path key={`cut-${edge.id}-${index}`} d={path} data-policy-link="true" className={styles.cutHit} onPointerDown={event=>event.preventDefault()} fill="none" stroke="transparent" strokeWidth="18" onClick={event=>{event.preventDefault();event.stopPropagation();void cutConnection(edge,segmentNodes[index]);}}/>))}</svg>
          {visibleEdges.map((edge,index)=>{
            const unsaved=isLocalPolicy(edge.id),routed=routedEdges.find(item=>item.edge.id===edge.id);
            const blocked=editBlock(edge);
            const point=edge.position??(routed?{x:routed.label.x-140,y:routed.label.y-55}:{x:80+(index%3)*340,y:120+Math.floor(index/3)*160});
            const title=edge.name.trim()||'Policy',typeLabel=policyTypeLabel(edge.type);
            return <article key={edge.id} data-topology-node={edge.id} role="button" tabIndex={0} className={`${styles.node} ${styles.policyCard} ${unsaved?styles.pendingLabel:''}`} style={{left:point.x,top:point.y}} aria-label={`${title}. Drag to move or press Enter to configure.`}
              onPointerDown={event=>{if(tool!=='cursor'||saving||event.button!==0||(event.target as Element).closest('button'))return;event.preventDefault();event.currentTarget.focus({preventScroll:true});suppressPolicyClick.current=false;policyDrag.current={id:edge.id,pointer:event.pointerId,x:event.clientX,y:event.clientY,left:point.x,top:point.y,cameraX:cameraRef.current.x,cameraY:cameraRef.current.y,pending:unsaved};event.currentTarget.setPointerCapture(event.pointerId);}}
              onPointerMove={event=>{const current=policyDrag.current;if(!current||current.id!==edge.id||current.pointer!==event.pointerId)return;if(Math.hypot(event.clientX-current.x,event.clientY-current.y)>4)suppressPolicyClick.current=true;if(!suppressPolicyClick.current)return;const view=viewport.current;if(view){const rect=view.getBoundingClientRect(),dx=event.clientX>rect.right-60?-18:event.clientX<rect.left+60?18:0,dy=event.clientY>rect.bottom-60?-18:event.clientY<rect.top+60?18:0;if(dx||dy)moveCamera({x:cameraRef.current.x+dx,y:cameraRef.current.y+dy});}movePolicy(edge.id,{x:Math.max(-1000000,Math.min(1000000,current.left+(event.clientX-current.x-cameraRef.current.x+current.cameraX)/scale)),y:Math.max(-1000000,Math.min(1000000,current.top+(event.clientY-current.y-cameraRef.current.y+current.cameraY)/scale))},unsaved);}}
              onPointerUp={event=>void finishPolicyDrag(event)} onPointerCancel={event=>void finishPolicyDrag(event)} onLostPointerCapture={event=>void finishPolicyDrag(event)}
              onKeyDown={event=>{if(event.target!==event.currentTarget||tool!=='cursor'||saving)return;if(event.key==='Enter'||event.key===' '){event.preventDefault();openEditor(edge);return;}const delta:Record<string,[number,number]>={ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]};if(delta[event.key]){event.preventDefault();const [dx,dy]=delta[event.key];movePolicy(edge.id,{x:Math.max(-1000000,Math.min(1000000,point.x+dx)),y:Math.max(-1000000,Math.min(1000000,point.y+dy))},unsaved);if(!unsaved&&latest.current)void save(latest.current);}}}
              onClick={event=>{if((event.target as Element).closest('button'))return;if(suppressPolicyClick.current){suppressPolicyClick.current=false;return;}if(tool==='trash')void requestPolicyDeletion(edge);else if(tool==='cursor'&&!saving)openEditor(edge);}}>
              <button type="button" data-port-side="left" className={`${styles.port} ${styles.inputPort}`} disabled={!!blocked||saving||tool!=='cursor'} aria-label={edge.type==='sharding'?`Connect a database to ${title}, left circle`:`Configure ${title} input database`} title={edge.type==='sharding'?'Connect a database to this policy':'Drag from here to send data, or drop a connection here'} onPointerDown={event=>startLink(event,edge.id,'left')} onClick={()=>{if(keyboardSource)void addLink(keyboardSource,edge.id);}}/>
              <button type="button" data-port-side="right" className={`${styles.port} ${styles.outputPort}`} disabled={!!blocked||saving||tool!=='cursor'} aria-label={edge.type==='sharding'?`Connect a database to ${title}, right circle`:`Configure ${title} output database`} title={edge.type==='sharding'?'Connect a database to this policy':'Drag to a database input'} onPointerDown={event=>startLink(event,edge.id)} onClick={event=>{if(event.detail===0)setKeyboardSource(edge.id);}}/>
              <div className={styles.nodeHead}><Image src="/pollybase-symbol-transparent.png" alt="" width={28} height={28} sizes="96px"/><div><h2>{title}</h2><p>{typeLabel}</p></div></div><div className={styles.nodeFoot}><span>{blocked?'Locked · click for details':unsaved?'Unsaved draft · click Save policy to create':edge.draft?policyConfigurationStatus(edge,true,nodes).label:'Click to configure · drag to move'}</span></div>
            </article>;
          })}
          {nodes.map(node => <article key={node.id} data-topology-node={node.id} className={`${styles.node} ${connection?.target === node.id && connection.source !== node.id ? styles.linkTarget : ""}`} style={{ left: positions[node.id].x, top: positions[node.id].y }} tabIndex={0} aria-label={`${node.name}. Drag to move, or use arrow keys.`}
            onKeyDown={event => { const delta: Record<string, [number, number]> = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }; if (tool!=='cursor' || event.target !== event.currentTarget || !delta[event.key] || busy.current) return; event.preventDefault(); const [dx, dy] = delta[event.key]; const p = positions[node.id]; void save({ ...graph, positions: { ...positions, [node.id]: { x: Math.max(-1000000, Math.min(1000000, p.x + dx)), y: Math.max(-1000000, Math.min(1000000, p.y + dy)) } } }); }}
            onPointerDown={event => { if (tool!=='cursor' || (event.target as HTMLElement).closest('button') || busy.current || event.button !== 0) return; const p = positions[node.id]; drag.current = { id: node.id, pointer: event.pointerId, x: event.clientX, y: event.clientY, left: p.x, top: p.y, scrollX: cameraRef.current.x, scrollY: cameraRef.current.y }; event.currentTarget.setPointerCapture(event.pointerId); }}
            onPointerMove={event => { const d = drag.current, view = viewport.current; if (!d || d.id !== node.id || !view || !latest.current) return; const bounds = view.getBoundingClientRect();
              const dx=event.clientX>bounds.right-60?-18:event.clientX<bounds.left+60?18:0,dy=event.clientY>bounds.bottom-60?-18:event.clientY<bounds.top+60?18:0;
              if(dx||dy)moveCamera({x:cameraRef.current.x+dx,y:cameraRef.current.y+dy});
              update({...latest.current,positions:{...positions,[node.id]:{x:Math.max(-1000000,Math.min(1000000,d.left+(event.clientX-d.x-cameraRef.current.x+d.scrollX)/scale)),y:Math.max(-1000000,Math.min(1000000,d.top+(event.clientY-d.y-cameraRef.current.y+d.scrollY)/scale))}}}); }}
            onPointerUp={event => { if (drag.current?.id !== node.id) return; drag.current = null; event.currentTarget.releasePointerCapture(event.pointerId); if (latest.current) void save(latest.current); }} onPointerCancel={() => { drag.current = null; if (latest.current) void save(latest.current); }}>
            <button type="button" data-port-side="left" className={`${styles.port} ${styles.inputPort}`} disabled={saving||tool!=='cursor'} aria-label={`Connect to ${node.name}`} title="Drag from here to send data, or drop a connection here" onPointerDown={event=>startLink(event,node.id,'left')} onClick={() => keyboardSource && addLink(keyboardSource, node.id)}/>
            <button type="button" data-port-side="right" className={`${styles.port} ${styles.outputPort}`} disabled={saving||tool!=='cursor'} aria-label={`Draw a policy link from ${node.name}`} title="Drag to another database" onPointerDown={event => startLink(event, node.id)} onClick={event => { if (event.detail === 0) setKeyboardSource(node.id); }} aria-pressed={keyboardSource === node.id}/>
            <div className={styles.nodeHead}><DatabaseProviderIcon adapter={node.adapter} size={26} /><div><h2>{node.name}</h2><p>{node.region || 'Region unspecified'} · {databaseProviderLabels[node.adapter]}</p></div></div><div className={styles.nodeFoot}><span>{node.status === 'connected' ? 'Verified' : 'Not verified'}</span></div>
          </article>)}
        </div></div>
      </div>}
    </div>
    <dialog ref={removalDialog} className={`${styles.dialog} ${styles.removeDialog}`} role="alertdialog" aria-labelledby={`${markerId}-remove-title`} aria-describedby={`${markerId}-remove-description`} onCancel={event=>{if(saving)event.preventDefault();else setRemovingEdge(null);}}>
      <header><h2 id={`${markerId}-remove-title`}>{checkingRemoval?'Checking policy…':removalBlocked?'Cannot delete policy yet':'Delete policy?'}</h2><button type="button" disabled={saving} aria-label="Close removal dialog" onClick={()=>{removalDialog.current?.close();setRemovingEdge(null);}}><X size={20}/></button></header>
      <p id={`${markerId}-remove-description`}>{checkingRemoval?'Checking whether a live collection uses this policy…':removalBlocked?'Deletion is paused to protect your data.':removalLive?'Deleting stops routing. For sharded tables, Pollybase restores all verified rows and original permissions on the source before removing the policy. Other databases keep their local rows and stop syncing.':`Remove “${removingEdge?.name||'Policy'}” and its connections from the canvas? Database records will not be deleted.`}</p>
      <label><span>Type <strong>{removingEdge?.name||'Policy'}</strong> to confirm</span><input autoComplete="off" spellCheck={false} value={deleteName} disabled={saving||checkingRemoval} onChange={event=>setDeleteName(event.target.value)}/></label>{(removalError||deleteBlocked)&&<p role="alert" className={styles.error}>{removalError||deleteBlocked}</p>}
      <footer><button type="button" className={styles.cancelRemoval} disabled={saving} onClick={()=>{removalDialog.current?.close();setRemovingEdge(null);}} autoFocus>{removalBlocked?'Close':'Cancel'}</button>{!checkingRemoval&&!removalBlocked&&<button type="button" className={styles.confirmRemoval} aria-busy={saving} disabled={saving||!!deleteBlocked||checkingRemoval||deleteName!==(removingEdge?.name||'Policy')} onClick={()=>void confirmRemoval()}>{saving?<><MigrationSpinner size={14}/>Deleting…</>:'Delete policy'}</button>}</footer>
    </dialog>
    <dialog aria-label="Policy link editor" ref={dialog} className={`${styles.dialog} ${styles.editorDialog}`} onCancel={event=>{if(saving)event.preventDefault();else setEditing(null);}}>
      <header><h2>{editorBlock?'Policy locked':livePolicy?'Live sharding policy':'Configure policy'}</h2><button type="button" disabled={saving} aria-label="Close editor" onClick={()=>{dialog.current?.close();setEditing(null);}}><X size={20}/></button></header>
      <div className={styles.dialogBody}><div ref={editorContent} className={styles.dialogContent}>
      <p>{editorBlock|| (livePolicy?'This policy serves a live API collection. Its type, strategy, and shard key are locked. Manage storage and migration on the Policies page.':'Connect databases using the card circles. Deploy sharding and replication tables in Policies. Routing overrides apply when saved.')}</p>
      <form onChange={()=>setSaveNotice('')} onSubmit={async event=>{
        event.preventDefault();if(!editing||!graph||editorBlock||saving||!policyChanged||policyIssue)return;
        const definition=editing.type==='sharding'?withShardingMembers(editing,policyDatabaseIDs(wiredPolicy??editing)):editing;
        const source=nodes.find(node=>node.id===definition.source),target=nodes.find(node=>node.id===definition.target);if((definition.source&&!source)||(definition.target&&!target)||(source&&target&&(source.id===target.id||!compatibleAdapters(source.adapter,target.adapter)))){setError('Connect different databases with compatible engines.');return;}const complete=!!source&&!!target;
        if(complete&&graph.edges.some(edge=>!edge.draft&&edge.id!==definition.id&&edge.source===definition.source&&edge.target===definition.target&&edge.type===definition.type)){setError('This policy type already links these databases.');return;}
        const policy={...definition,draft:!complete,name:definition.name.trim()||`${definition.type.charAt(0).toUpperCase()+definition.type.slice(1)} policy`};
        if(!complete){setPending(current=>[...current.filter(edge=>edge.id!==policy.id),policy]);setEditing(policy);setSaveNotice(editing.type==='sharding'?'Draft kept in this browser tab. Connect at least two databases to this policy on the canvas before creating it.':'Draft kept in this browser tab. Connect a source and target before creating the policy.');return;}
        if(await save({...graph,positions,edges:[...graph.edges.filter(edge=>edge.id!==editing.id),policy]})){setPending(current=>current.filter(edge=>edge.id!==editing.id));dialog.current?.close();setEditing(null);setSaveNotice('');toast.success('Policy saved',{id:`${notificationId}-saved`,toasterId:notificationId,description:`${policy.name} · ${policyConfigurationStatus(saved.current?.edges.find(edge=>edge.id===policy.id)??policy,true,nodes).label}`});}
      }}>
        {error&&<p role="alert" className={styles.error}>{error}</p>}
        <fieldset disabled={saving||!!editorBlock}>
          <label>Name<input placeholder="Policy name" maxLength={160} value={editing?.name??''} onChange={event=>setEditing(value=>value&&({...value,name:event.target.value}))}/></label>
          <label>Policy type<select aria-describedby={editing?.type==='replication'||editing?.type==='routing'?'policy-type-help':undefined} disabled={lockedPolicy} value={editing?.type??'replication'} onChange={event=>setEditing(value=>value&&({...value,type:event.target.value,settings:defaultPolicySettings(event.target.value)}))}>{policyTypes.filter(type=>type!=="resilience"||editing?.type==="resilience").map(type=><option key={type} value={type} disabled={!!editing && !!connectionIssue(editing,type) || graph?.edges.some(edge=>edge.id!==editing?.id&&edge.source===editing?.source&&edge.target===editing?.target&&edge.type===type)}>{type==="resilience"?"resilience (legacy)":type}{!!editing && (!!connectionIssue(editing,type) || graph?.edges.some(edge=>edge.id!==editing.id&&edge.source===editing.source&&edge.target===editing.target&&edge.type===type)) ? " · Unavailable" : ""}</option>)}</select></label>
          {editing?.type==='replication'&&<p id="policy-type-help">Replication keeps copies of selected tables on target databases. Choose the source to copy from and the targets that should receive updates. Save the policy, then initialize each table in Policies → Replication.</p>}
          {editing?.type==='routing'&&<p id="policy-type-help">Routing distributes eligible reads between the source and its initialized replicas. Choose a source and its replication targets. Saving this policy applies the read-routing settings below. Enable automatic recovery separately in Policies → Routing.</p>}
          {unavailableTypes.length>0 && <div role="note" aria-label="Unavailable policy types">{unavailableTypes.map(({type,reason})=><p key={type}><strong>{policyTypeLabel(type)}</strong> · {reason}</p>)}</div>}
          {editing && (policyIssue || replicationIssue || editing.type==='sharding') &&
            <p role="status">{policyIssue || replicationIssue || 'Sharding and replication can share databases when your plan allows both policies. Choose different tables for each. For a sharded table, use Copies per row to add a mirror.'}</p>}
          {editing?.type!=='sharding'&&<div className={styles.endpointFields}>
            <details name="policy-connection-dropdown" className={styles.connectionDropdown}><summary>Source · {nodes.find(node=>node.id===editing?.source)?.name??'Select connected database'}</summary><div className={styles.connectionOptions} role="group" aria-label="Source database">{attachedDatabases.map(node=><label key={node.id}><input type="radio" name="policy-source" disabled={lockedPolicy} checked={editing?.source===node.id} onChange={()=>chooseSource(node.id)}/>{node.name}</label>)}{!attachedDatabases.length&&<p>Connect a database to the policy using its circles.</p>}</div></details>
            <details name="policy-connection-dropdown" className={styles.connectionDropdown}><summary>Targets · {new Set([editing?.target,...editing?.targets??[]].filter(Boolean)).size} selected</summary><div className={styles.connectionOptions} role="group" aria-label="Target databases">{attachedDatabases.filter(node=>node.id!==editing?.source).map(node=><label key={node.id}><input type="checkbox" disabled={lockedPolicy} checked={!!editing&&(editing.target===node.id||!!editing.targets?.includes(node.id))} onChange={event=>chooseTarget(node.id,event.target.checked)}/>{node.name}</label>)}{attachedDatabases.length<2&&<p>Connect another database to this policy to select targets.</p>}</div></details>
          </div>}
          {editing?.type==='sharding'&&<>
            <label>Partition strategy<select disabled={lockedPolicy} aria-describedby="partition-strategy-help" value={editing.settings?.strategy??'hash'} onChange={event=>patchSettings({strategy:event.target.value,rangeBoundaries:event.target.value==='range'?'1000, 10000':'',timeInterval:event.target.value==='time'?'month':''})}><option value="hash">Hash · distribute by key</option><option value="range">Numeric range · group by boundaries</option><option value="time">Time · group by day or month</option></select></label>
            <p id="partition-strategy-help">{editing.settings?.strategy==='range'?'Keep each numeric range together. Useful for numeric IDs or amounts. Each range moves as a group; uneven ranges can create hot spots.':editing.settings?.strategy==='time'?'Keep each UTC day or month together. Useful for dates and event timestamps. The current period can receive most writes.':'Recommended for general use. Distributes keys across fixed virtual buckets; adding databases rebalances buckets while identical keys stay together.'}</p>
            {editing.settings?.strategy==='range'&&<label>Range boundaries<input disabled={lockedPolicy} required maxLength={8192} placeholder="1000, 10000" value={editing.settings.rangeBoundaries??''} onChange={event=>patchSettings({rangeBoundaries:event.target.value})}/><small>Increasing decimal numbers, separated by commas. For 1000, 10000: below 1000; 1000 to below 10000; 10000 and above. A boundary belongs to the range starting there. Ranges may share a database.</small></label>}
            {editing.settings?.strategy==='time'&&<label>Time interval<select disabled={lockedPolicy} value={editing.settings.timeInterval??'month'} onChange={event=>patchSettings({timeInterval:event.target.value})}><option value="day">Day · UTC</option><option value="month">Month · UTC</option></select><small>Use an ISO date (2026-12-22) or a timestamp with timezone (2026-12-22T10:30:00Z). Periods may share a bucket or database.</small></label>}
            {editing.settings?.keyMode==='auto'?<p><strong>Pollybase-managed routing</strong><br/>{editing.settings?.strategy==='range'?'Choose an existing numeric column when setting up each table on the Policies page.':editing.settings?.strategy==='time'?'Choose an existing date or timestamp column when setting up each table on the Policies page.':'Pollybase detects each table’s primary key when you select the table. It does not need to be named id. No extra column is added.'}</p>:<p><strong>Existing routing field: <code>{editing.settings?.key??'id'}</code></strong><br/>This saved policy keeps its current routing. {lockedPolicy?'Live routing cannot change in place.':<button type="button" onClick={()=>patchSettings({keyMode:'auto',key:''})}>Use Pollybase-managed routing</button>}</p>}
            <p>{policyDatabaseIDs(wiredPolicy??editing).length} databases connected on the canvas. {managedPlan?'This partition needs isolated storage before activation. Finish provisioning or migrate it, then save this policy again.':'Pollybase manages shard placement and rebalancing. Migration starts after table setup on the Policies page.'}</p>
          </>}
          {editing?.type==='replication'&&<>
            <label>Replication mode<select aria-describedby="replication-mode-help" value={editing.settings?.mode??'asynchronous'} onChange={event=>patchSettings({mode:event.target.value})}><option value="asynchronous">Asynchronous</option><option disabled={snapshotReplication} value="synchronous">Synchronous</option></select></label>
            <p id="replication-mode-help">{snapshotReplication?'PollyDB uses asynchronous snapshot or incremental copies. Choose the copy method when starting a table on the Replication tab.':editing.settings?.mode==='synchronous'?'Synchronous replication waits for the configured PostgreSQL standby to acknowledge source writes. Configure the synchronous standby before enabling this mode.':'Asynchronous replication copies committed changes to targets without waiting for them before completing a source write. Replicas can briefly lag behind the source.'}</p>
            <p>Targets must finish their initial table copy before they can serve routed reads. Sharding and replication can share databases when your plan allows both; choose different tables for each policy.</p>
          </>}
          {editing?.type==='routing'&&<><label>Routing strategy<select aria-describedby="routing-strategy-help" value={editing.settings?.strategy??'read-preferred'} onChange={event=>patchSettings({strategy:event.target.value,readWeight:event.target.value==='primary-only'?0:event.target.value==='round-robin'?50:100})}><option value="read-preferred">Prefer target for reads</option><option value="round-robin">Round robin</option><option value="primary-only">Primary only</option></select></label>
          <p id="routing-strategy-help">{editing.settings?.strategy==='primary-only'?'Keep all reads on the source. You can change the strategy later to send eligible reads to replicas.':editing.settings?.strategy==='round-robin'?'Alternate eligible reads between the source and healthy replica targets.':'Prefer healthy, initialized replicas for eligible reads. Replica traffic controls the share sent to targets; remaining reads use the source.'}</p>
          {editing.settings?.strategy==="read-preferred"&&<label className={styles.replicaTraffic}>Replica traffic · {replicaTraffic}%<input type="range" min={0} max={100} value={replicaTraffic} aria-valuetext={`${replicaTraffic}% of eligible reads`} style={{"--replica-traffic":`${replicaTraffic}%`} as CSSProperties} onChange={event=>patchSettings({readWeight:Number(event.target.value)})}/></label>}
          <p>Only healthy replicas of the requested table can serve reads. PollyDB must finish isolation and replication setup first. Snapshot and incremental replicas need a successful check within two minutes. Round robin alternates the source with eligible targets. Keep one override per source. Multiple overrides force source-only reads.</p></>}
          {editing?.type==='resilience'&&<p>Read fallback runs automatically. This link documents intent only. To promote a table, open Policies → Routing and confirm the destination.</p>}
          <label>Description<textarea maxLength={1000} value={editing?.description??''} onChange={event=>setEditing(value=>value&&({...value,description:event.target.value}))}/></label>
        </fieldset>
        <footer><button type="button" disabled={saving||!!editorBlock&&(!savedPolicy||policyLocks?.[savedPolicy.id]!=='stopping')} onClick={()=>{if(editing)void requestPolicyDeletion(editing);}}>Delete policy</button><button className={styles.primary} type="submit" disabled={saving||!!editorBlock||!editing||!!policyIssue||!policyChanged}>{saving?'Saving…':livePolicy?'Save details':'Save policy'}</button></footer>
        {saveNotice&&<p role="status">{saveNotice}</p>}
      </form>
      {editing?.type==='sharding'&&<p>Collection setup, migration, and shard storage are managed on the <Link className={styles.inlineLink} href={policiesHref}>Policies</Link> page.</p>}
      </div>
      </div>
    </dialog>
  </div>;
}
