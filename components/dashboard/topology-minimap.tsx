"use client";

import { useEffect, useRef, useState, type RefObject, type PointerEvent } from 'react';
import type { TopologyPoint } from '@/lib/clusters/topology';
import styles from './topology-minimap.module.css';

type MiniNode = TopologyPoint & { id: string; name: string; policy: boolean };
type Bounds = { x: number; y: number; width: number; height: number };

export default function TopologyMinimap({ nodes, paths, camera, scale, viewport, onNavigate }: {
  nodes: MiniNode[]; paths: string[]; camera: TopologyPoint; scale: number;
  viewport: RefObject<HTMLDivElement | null>; onNavigate: (point: TopologyPoint) => void;
}) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const gesture = useRef<{ pointer: number; bounds: Bounds } | null>(null);
  const [dragBounds, setDragBounds] = useState<Bounds | null>(null);
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(element);
    return () => observer.disconnect();
  }, [viewport]);
  const visible = { x: -camera.x / scale, y: -camera.y / scale, width: size.width / scale, height: size.height / scale };
  const left = Math.min(visible.x, ...nodes.map(node => node.x)) - 80;
  const top = Math.min(visible.y, ...nodes.map(node => node.y)) - 80;
  const right = Math.max(visible.x + visible.width, ...nodes.map(node => node.x + 280)) + 80;
  const bottom = Math.max(visible.y + visible.height, ...nodes.map(node => node.y + 110)) + 80;
  // Match the SVG's aspect ratio, keeping the map accurate without stretching cards.
  const width = Math.max(right - left, (bottom - top) * 1.6);
  const height = width / 1.6;
  const bounds = { x: (left + right - width) / 2, y: (top + bottom - height) / 2, width, height };
  const activeBounds = dragBounds ?? bounds;
  function navigate(event: PointerEvent<SVGSVGElement>, map: Bounds) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = map.x + (event.clientX - rect.left) / rect.width * map.width;
    const y = map.y + (event.clientY - rect.top) / rect.height * map.height;
    onNavigate({ x: size.width / 2 - x * scale, y: size.height / 2 - y * scale });
  }
  return <section className={styles.minimap} aria-label="Topology minimap">
    <svg viewBox={`${activeBounds.x} ${activeBounds.y} ${activeBounds.width} ${activeBounds.height}`} role="img" aria-label="Topology overview. Drag to pan the canvas." tabIndex={0}
      onPointerDown={event => { if (event.button !== 0) return; event.preventDefault(); gesture.current = { pointer: event.pointerId, bounds }; setDragBounds(bounds); event.currentTarget.setPointerCapture(event.pointerId); navigate(event, bounds); }}
      onPointerMove={event => { if (gesture.current?.pointer === event.pointerId) navigate(event, gesture.current.bounds); }}
      onPointerUp={event => { gesture.current = null; setDragBounds(null); event.currentTarget.releasePointerCapture(event.pointerId); }}
      onPointerCancel={() => { gesture.current = null; setDragBounds(null); }} onLostPointerCapture={() => { gesture.current = null; setDragBounds(null); }}
      onKeyDown={event => { const delta: Record<string, [number, number]> = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }; const step = delta[event.key]; if (step) { event.preventDefault(); onNavigate({ x: camera.x + step[0], y: camera.y + step[1] }); } }}>
      {paths.map((path, index) => <path key={index} d={path} fill="none" stroke="#8b80ef" strokeWidth={2 * width / 208} />)}
      {nodes.map(node => <rect key={node.id} x={node.x} y={node.y} width="280" height="110" rx="16" className={node.policy ? styles.policy : styles.database}><title>{node.name}</title></rect>)}
      <rect x={visible.x} y={visible.y} width={visible.width} height={visible.height} className={styles.visible} strokeWidth={1.5 * width / 208} />
    </svg>
  </section>;
}
