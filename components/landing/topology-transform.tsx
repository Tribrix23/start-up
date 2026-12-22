"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { Database } from "@phosphor-icons/react";
import styles from "./topology-transform.module.css";
import { paintReservoir, paintReservoirGlow, waterColumns, waterRows, type WaterSurface } from "@/lib/landing/reservoir";
import { animationBudget, lighterAnimationBudget } from "@/lib/landing/animation-budget";
import { FramePacer } from "@/lib/landing/particle-flow";

const fields = [
  { label: "Engine", color: "#1649b7" },
  { label: "Region", color: "#5823bd" },
  { label: "Topology", color: "#9a4707" },
  { label: "Connection", color: "#006958" },
];

const cards = [
  { title: "Primary", name: "rds-ap", values: ["PostgreSQL", "Singapore", "Read / write", "Private VPC"] },
  { title: "Replica", name: "neon-eu", values: ["PostgreSQL", "Frankfurt", "Read replica", "Private link"] },
  { title: "Analytics", name: "warehouse", values: ["Snowflake", "Singapore", "Warehouse", "Private link"] },
];

const duration = 3.6;
const averageFlight = 1.41;
// Periodic conveyor speed: slow glide (cruiseSpeed) plus a raised-cosine suction surge peaking late in each cycle.
const cruiseSpeed = 0.3;
const suctionBoost = 1.4;
const suctionPeakShift = 0.3;
const startingFill = 0.2;
const fillCeiling = 0.72;
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const fract = (value: number) => value - Math.floor(value);
const smooth = (value: number) => value * value * (3 - 2 * value);
const hash = (index: number, salt: number) => fract(Math.sin(index * 127.1 + salt * 311.7) * 43758.5453123);
const warp = (t: number) => cruiseSpeed * t + suctionBoost * (t / 2 - (Math.sin(2 * Math.PI * (t - suctionPeakShift)) + Math.sin(2 * Math.PI * suctionPeakShift)) / (4 * Math.PI));

// Precomputed sine lookup table removes thousands of trig calls from the per-frame loop.
const SIN_BITS = 512;
const SIN_MASK = SIN_BITS - 1;
const RAD_TO_LUT = SIN_BITS / (Math.PI * 2);
const SIN_LUT = new Float32Array(SIN_BITS);
for (let i = 0; i < SIN_BITS; i++) SIN_LUT[i] = Math.sin((i / SIN_BITS) * Math.PI * 2);
const fastSin = (rad: number) => SIN_LUT[((rad * RAD_TO_LUT) | 0) & SIN_MASK];

const streamLanes = [
  { startY: 162, cp1Y: 120, cp2Y: 132, endY: 148, alphaMul: 1, ramp: ["#c4b5fd", "#a78bfa", "#93c5fd", "#7dd3fc", "#60a5fa", "#38bdf8", "#7dd3fc", "#bae6fd"], glowRgb: "96, 165, 250" },
  { startY: 204, cp1Y: 184, cp2Y: 212, endY: 218, alphaMul: 0.96, ramp: ["#f5f3ff", "#e9d5ff", "#d8b4fe", "#c084fc", "#c4b5fd", "#d8b4fe", "#e9d5ff", "#f3e8ff"], glowRgb: "216, 180, 254" },
  { startY: 252, cp1Y: 274, cp2Y: 282, endY: 288, alphaMul: 1, ramp: ["#d8b4fe", "#c084fc", "#e2b8a8", "#f5c07a", "#fbbf24", "#f59e0b", "#fcd34d", "#fde68a"], glowRgb: "251, 191, 36" },
  { startY: 294, cp1Y: 368, cp2Y: 364, endY: 356, alphaMul: 0.98, ramp: ["#c4b5fd", "#94b9b8", "#6ee7b7", "#5eead4", "#34d399", "#10b981", "#34d399", "#a7f3d0"], glowRgb: "52, 211, 153" },
  { startY: 326, cp1Y: 416, cp2Y: 416, endY: 406, alphaMul: 0.68, ramp: ["#c4b5fd", "#c084fc", "#d8a4c8", "#e899b8", "#f472b6", "#fb7185", "#f9a8d4", "#fbcfe8"], glowRgb: "244, 114, 182" },
];

// Deduplicate palette colors across all stream lanes and spark colors for batched Canvas2D fills.
const SPARK_COLORS = ["#ffffff", "#f3e8ff", "#c084fc", "#a78bfa"] as const;
const PALETTE: string[] = [];
const colorToId = new Map<string, number>();
function internColor(hex: string): number {
  let id = colorToId.get(hex);
  if (id === undefined) {
    id = PALETTE.length;
    PALETTE.push(hex);
    colorToId.set(hex, id);
  }
  return id;
}
const laneRampColorIds = streamLanes.map((lane) => Uint8Array.from(lane.ramp.map(internColor)));
const sparkColorIds = SPARK_COLORS.map(internColor);
const ALPHA_TIERS = [0.34, 0.64, 0.92] as const;
const BUCKET_COUNT = PALETTE.length * ALPHA_TIERS.length;

function createGlowSprite(rgb: string, size = 20): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  if (g) {
    const r = size / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, "rgba(255, 255, 255, 1)");
    grad.addColorStop(0.28, `rgba(${rgb}, 0.88)`);
    grad.addColorStop(0.62, `rgba(${rgb}, 0.28)`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  }
  return c;
}

function createStarSprite(color: string, size = 24): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  if (g) {
    const cx = size / 2;
    const outer = size * 0.46;
    const inner = outer * 0.28;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(cx, cx - outer);
    g.lineTo(cx + inner, cx - inner);
    g.lineTo(cx + outer, cx);
    g.lineTo(cx + inner, cx + inner);
    g.lineTo(cx, cx + outer);
    g.lineTo(cx - inner, cx + inner);
    g.lineTo(cx - outer, cx);
    g.lineTo(cx - inner, cx - inner);
    g.closePath();
    g.fill();
  }
  return c;
}

export default function TopologyTransform() {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const beamRef = useRef<HTMLDivElement>(null);
  const incoming = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    const scene = stage.current;
    const surface = canvas.current;
    const context = surface?.getContext("2d");
    if (!scene || !surface || !context) return;

    const whiteGlow = createGlowSprite("233, 213, 255");
    const laneGlows = streamLanes.map((lane) => createGlowSprite(lane.glowRgb));
    const starWhite = createStarSprite("#ffffff");
    const starViolet = createStarSprite("#c084fc");

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let disposed = false;
    let measured = false;
    let frame = 0;
    let elapsed = 0;
    let absorbedParticles = 0;
    let arrivalGlow = 0;
    let previous: number | undefined;
    let width = 0;
    let height = 0;
    let cardWidth = 0;
    let beam = 0;
    let tankCenter = 0;
    let spacing = 0;
    let uHit = 0;
    let crossingStart = 0;
    let slowFrames = 0;
    let renderCost = 0;
    let budgetDirty = false;
    let reportStarted: number | undefined;
    let reportedFrames = 0;
    const pacer = new FramePacer();
    const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    let compact = window.matchMedia("(max-width: 720px)").matches || (navigator.maxTouchPoints > 0 && window.innerWidth < 1024);
    let budget = animationBudget({ compact, cores: device.hardwareConcurrency, memory: device.deviceMemory, saveData: device.connection?.saveData });
    let particleLimit = budget.particles;
    let sparkLimit = budget.sparks;

    // Pre-allocated flat geometry cache updated only on resize.
    const laneYFlat = new Float32Array(streamLanes.length * 4);
    const tank = { x: 0, top: 0, bottom: 0, radius: 0, rim: 0 };

    const waves = new Float32Array(waterColumns * waterRows);
    const velocities = new Float32Array(waves.length);
    const water: WaterSurface = (x, depth) => {
      const column = clamp((x + 1) / 2) * (waterColumns - 1);
      const row = clamp((depth + 1) / 2) * (waterRows - 1);
      const c = Math.min(waterColumns - 2, Math.floor(column));
      const r = Math.min(waterRows - 2, Math.floor(row));
      const i = r * waterColumns + c;
      const front = waves[i] + (waves[i + 1] - waves[i]) * (column - c);
      const back = waves[i + waterColumns] + (waves[i + waterColumns + 1] - waves[i + waterColumns]) * (column - c);
      const raw = (front + (back - front) * (row - r)) / 19;
      // Fast rational approximation of 5 * tanh(raw), visually identical on smooth ripples.
      return (5 * raw) / (1 + Math.abs(raw));
    };

    const poolSize = 1200;
    const sSpeed = new Float32Array(poolSize);
    const sStart = new Float32Array(poolSize);
    const sSize = new Float32Array(poolSize);
    const sAlpha = new Float32Array(poolSize);
    const sG = new Float32Array(poolSize);
    const sJit = new Float32Array(poolSize);
    const sWavePh = new Float32Array(poolSize);
    const sWaveAmp = new Float32Array(poolSize);
    const sBias = new Float32Array(poolSize);
    const sKind = new Uint8Array(poolSize);
    const sLane = new Uint8Array(poolSize);
    for (let i = 0; i < poolSize; i++) {
      const roll = hash(i, 3);
      const kind = roll < 0.56 ? 0 : roll < 0.84 ? 1 : roll < 0.95 ? 2 : 3;
      sKind[i] = kind;
      sLane[i] = i < poolSize * 0.86 ? i % 4 : 4;
      sSpeed[i] = 0.16 + hash(i, 1) * 0.22;
      sStart[i] = hash(i, 2);
      sSize[i] = kind === 0 ? 1.7 + hash(i, 4) * 0.85 : kind === 1 ? 2.7 + hash(i, 4) * 1.35 : kind === 2 ? 9.5 + hash(i, 4) * 6 : 4.2 + hash(i, 4) * 2;
      sAlpha[i] = kind === 0 ? 0.34 + hash(i, 5) * 0.5 : kind === 1 ? 0.5 + hash(i, 5) * 0.44 : kind === 2 ? 0.52 + hash(i, 5) * 0.36 : 0.74 + hash(i, 5) * 0.24;
      sG[i] = ((hash(i, 6) + hash(i, 7) + hash(i, 8)) / 3 - 0.5) * 2;
      sJit[i] = (hash(i, 9) - 0.5) * 22;
      sWavePh[i] = hash(i, 10) * Math.PI * 2;
      sWaveAmp[i] = 3 + hash(i, 11) * 6.5;
      sBias[i] = (hash(i, 12) - 0.5) * 0.16;
    }

    const sparkPoolSize = 180;
    const spHeight = new Float32Array(sparkPoolSize);
    const spPhase = new Float32Array(sparkPoolSize);
    const spSpeed = new Float32Array(sparkPoolSize);
    const spSize = new Float32Array(sparkPoolSize);
    const spAlpha = new Float32Array(sparkPoolSize);
    const spKind = new Uint8Array(sparkPoolSize); // 0 = rect, 1 = orb, 2 = star
    for (let index = 0; index < sparkPoolSize; index++) {
      const star = hash(index, 8) < 0.065;
      const sizeRoll = hash(index, 7);
      const orb = !star && sizeRoll > 0.78;
      spHeight[index] = fract(index * 0.61803399);
      spPhase[index] = hash(index, 4);
      spSpeed[index] = 0.42 + hash(index, 5) * 0.55;
      spKind[index] = star ? 2 : orb ? 1 : 0;
      spSize[index] = orb ? 9 + hash(index, 9) * 5.5 : sizeRoll > 0.42 ? 2.6 + hash(index, 10) * 1.3 : 1.7 + hash(index, 11) * 0.9;
      spAlpha[index] = orb ? 0.58 + hash(index, 12) * 0.34 : 0.48 + hash(index, 13) * 0.5;
    }

    // Reusable per-frame bucket structures for batched rect fills (zero GC allocations).
    const maxRects = poolSize + sparkPoolSize;
    const rectX = new Float32Array(maxRects);
    const rectY = new Float32Array(maxRects);
    const rectS = new Float32Array(maxRects);
    const rectNext = new Int32Array(maxRects);
    const bucketHead = new Int32Array(BUCKET_COUNT);

    function draw(now: number) {
      frame = 0;
      if (disposed || !measured || !context || !visible || document.hidden) return;
      // Bounded paint rate prevents 120/144Hz screens from multiplying canvas work.
      if (!reducedMotion.matches && !pacer.due(now, budget.fps)) {
        frame = requestAnimationFrame(draw);
        return;
      }
      const renderStarted = performance.now();
      if (budgetDirty) { applyBudget(); budgetDirty = false; }
      const still = reducedMotion.matches;
      let delta = 0;
      if (visible && !still && previous !== undefined) {
        delta = Math.min((now - previous) / 1000, 0.05);
        // A long main-thread stall must not fling particles across the whole stream.
        elapsed += delta;
      }
      previous = now;
      const time = still ? 0 : elapsed;
      const cycle = Math.floor(time / duration);
      const phase = time % duration;
      const active = cycle % cards.length;
      const progress = warp(phase / duration);
      const contact = clamp((phase - crossingStart) * 12) * clamp((duration - phase) * 12);

      // Update beam opacity directly instead of invalidating a custom property across the whole stage subtree.
      if (beamRef.current) {
        beamRef.current.style.opacity = String(0.76 + contact * 0.24);
      }

      for (let index = 0; index < cards.length; index++) {
        const card = incoming.current[index];
        if (!card) continue;
        const place = (index - active + cards.length) % cards.length;
        const u = progress - place;
        const cardX = beam - spacing + progress * spacing - place * spacing;
        const suctionProgress = clamp((u - uHit) / (1 - uHit));
        const cut = clamp((cardX + cardWidth - beam) / cardWidth);
        const squeezeY = 1 - 0.05 * suctionProgress * suctionProgress;
        card.style.transform = `translate3d(${cardX.toFixed(1)}px, -50%, 0) scaleY(${squeezeY.toFixed(4)})`;
        card.style.visibility = still || cut >= 1 ? "hidden" : "visible";
      }

      context.clearRect(0, 0, width, height);

      if (!still) {
        // O(1) analytic arrival estimate replaces iterating thousands of unused particle objects.
        const landed = delta * (particleLimit / averageFlight);
        absorbedParticles += landed;
        const normalizedArrivals = landed * (8200 / particleLimit);
        const energy = Math.min(1, normalizedArrivals / 45);
        arrivalGlow += (energy - arrivalGlow) * (1 - Math.exp(-delta * 8));

        // Inject motion near the inlet across a compact 18x10 water grid.
        const impact = Math.min(normalizedArrivals * 0.5, 130) * 4.3 * fastSin(time * 5.3);
        const impactRow = 4 + fastSin(time * 2.1) * 1.4;
        for (let row = 2; row <= 7; row++) {
          const weight = Math.max(0, 1 - Math.abs(row - impactRow) / 3.2);
          for (let column = 1; column <= 3; column++) {
            velocities[row * waterColumns + column] += impact * weight * (1 - Math.abs(column - 2) / 2.2);
          }
        }
        const steps = delta > 0.025 ? 2 : 1;
        const dt = delta / steps;
        for (let step = 0; step < steps; step++) {
          for (let row = 0; row < waterRows; row++) {
            const rowOffset = row * waterColumns;
            const up = row > 0 ? rowOffset - waterColumns : rowOffset;
            const down = row < waterRows - 1 ? rowOffset + waterColumns : rowOffset;
            for (let column = 0; column < waterColumns; column++) {
              const i = rowOffset + column;
              const center = waves[i];
              const horizontal = waves[column > 0 ? i - 1 : i] + waves[column < waterColumns - 1 ? i + 1 : i] - 2 * center;
              const vertical = waves[up + column] + waves[down + column] - 2 * center;
              const acceleration = horizontal * 1300 + vertical * 820 - center * 31 - velocities[i] * 2.3;
              velocities[i] += acceleration * dt;
            }
          }
          for (let i = 0; i < waves.length; i++) waves[i] += velocities[i] * dt;
        }
      } else {
        arrivalGlow = 0;
        waves.fill(0);
        velocities.fill(0);
      }

      const batches = absorbedParticles / particleLimit;
      const fill = still ? 0.45 : startingFill + (fillCeiling - startingFill) * (1 - Math.exp(-batches / 10));
      const level = tank.bottom - (tank.bottom - tank.top) * fill;
      paintReservoir(context, tank, level, water);
      paintReservoirGlow(context, tank, arrivalGlow, time);

      if (!still) {
        const mid = height * 0.5;
        const inletX = tank.x - tank.radius;
        const inletY = (tank.top + tank.bottom) * 0.5;
        const inletRadiusX = 3;
        const inletRadiusY = 6;

        context.beginPath();
        context.ellipse(inletX, inletY, inletRadiusX, inletRadiusY, 0, 0, Math.PI * 2);
        context.fillStyle = "#eee5ff66";
        context.strokeStyle = "#a98bd4";
        context.lineWidth = 1;
        context.fill();
        context.stroke();

        // Five-ribbon particle stream: batch all rect particles into (color x alpha-tier) buckets.
        const k = height / 472;
        const px = Math.max(0.65, k * 1.25);
        const streamSpan = inletX - beam;
        const x0 = beam + 2;
        const x1 = beam + streamSpan * 0.34;
        const x2 = beam + streamSpan * 0.68;
        const rate = compact ? 0.9 : 1;
        const streamCount = Math.min(poolSize, particleLimit);

        bucketHead.fill(-1);
        let rectCount = 0;

        context.save();
        context.beginPath();
        context.rect(0, 0, inletX + 1, height);
        context.clip();

        for (let index = 0; index < streamCount; index++) {
          const lane = sLane[index];
          const t = fract(time * sSpeed[index] * rate + sStart[index]);
          const fade = Math.min(1, t * 7.5) * Math.min(1, (1 - t) * 5.2);
          const alpha = sAlpha[index] * streamLanes[lane].alphaMul * fade;
          if (alpha <= 0.04) continue;
          const u = 1 - t;
          const uu = u * u;
          const tt = t * t;
          const baseY = lane * 4;
          const spread = (68 * u * Math.sqrt(u) + 4.5) * k;
          const y = uu * u * laneYFlat[baseY] + 3 * uu * t * laneYFlat[baseY + 1] + 3 * u * tt * laneYFlat[baseY + 2] + tt * t * laneYFlat[baseY + 3]
            + sG[index] * spread + sJit[index] * k * u + fastSin(t * 7.5 + sWavePh[index]) * u * sWaveAmp[index] * k;
          const x = uu * u * x0 + 3 * uu * t * x1 + 3 * u * tt * x2 + tt * t * inletX;
          const size = sSize[index] * px;
          const half = size * 0.5;

          if (sKind[index] === 2) {
            context.globalAlpha = alpha;
            context.drawImage(t < 0.34 ? whiteGlow : laneGlows[lane], (x - half) | 0, (y - half) | 0, size, size);
          } else {
            const rampIdx = Math.min(7, Math.max(0, ((t + sBias[index]) * 7.99) | 0));
            const colorId = laneRampColorIds[lane][rampIdx];
            const tier = alpha < 0.48 ? 0 : alpha < 0.78 ? 1 : 2;
            const bucket = tier * PALETTE.length + colorId;
            rectX[rectCount] = x - half;
            rectY[rectCount] = y - half;
            rectS[rectCount] = size;
            rectNext[rectCount] = bucketHead[bucket];
            bucketHead[bucket] = rectCount++;
          }
        }

        // Flush batched stream rects (<= ~50 fill calls instead of thousands).
        for (let tier = 0; tier < ALPHA_TIERS.length; tier++) {
          context.globalAlpha = ALPHA_TIERS[tier];
          const tierBase = tier * PALETTE.length;
          for (let c = 0; c < PALETTE.length; c++) {
            let idx = bucketHead[tierBase + c];
            if (idx === -1) continue;
            context.fillStyle = PALETTE[c];
            context.beginPath();
            while (idx !== -1) {
              const s = rectS[idx];
              context.rect(rectX[idx], rectY[idx], s, s);
              idx = rectNext[idx];
            }
            context.fill();
          }
        }
        context.restore();

        // Vertical beam particle curtain: pre-rendered star/orb sprites + batched rects.
        const maxLeft = compact ? 18 : 27;
        const maxRight = compact ? 20 : 29;
        const activeSparks = Math.min(sparkPoolSize, sparkLimit);
        bucketHead.fill(-1);
        rectCount = 0;

        for (let index = 0; index < activeSparks; index++) {
          const life = fract(time * spSpeed[index] + spPhase[index]);
          const h = spHeight[index];
          const edgeFade = clamp(Math.min(h, 1 - h) / 0.045);

          let x: number;
          let alpha: number;
          if (life < 0.46) {
            const incomingT = life / 0.46;
            const pull = incomingT * incomingT;
            x = beam - (1 - pull) * maxLeft;
            alpha = smooth(clamp(incomingT / 0.16)) * (0.68 + 0.32 * pull) * edgeFade;
          } else {
            const outgoing = (life - 0.46) / 0.54;
            const inv = 1 - outgoing;
            const push = 1 - inv * inv;
            x = beam + push * maxRight;
            alpha = (1 - smooth(clamp((outgoing - 0.65) / 0.35))) * (1 - push * 0.3) * edgeFade;
          }
          const y = mid + (h * 2 - 1) * height * 0.44;
          const absDist = Math.abs(x - beam);
          const inCore = absDist < 10;
          const finalAlpha = Math.min(1, spAlpha[index] * alpha * (0.86 + contact * 0.14));
          if (finalAlpha <= 0.04) continue;
          const msize = spSize[index] * px;
          const kind = spKind[index];

          if (kind === 2) {
            const drawSize = msize * (inCore ? 4.2 : 3.5);
            const half = drawSize * 0.5;
            context.globalAlpha = finalAlpha;
            context.drawImage(inCore ? starWhite : starViolet, (x - half) | 0, (y - half) | 0, drawSize, drawSize);
          } else if (kind === 1) {
            const half = msize * 0.5;
            context.globalAlpha = finalAlpha;
            context.drawImage(whiteGlow, (x - half) | 0, (y - half) | 0, msize, msize);
          } else {
            const sparkIdx = inCore ? (msize > 2.6 * px ? 0 : 1) : absDist < 18 ? 2 : 3;
            const colorId = sparkColorIds[sparkIdx];
            const tier = finalAlpha < 0.48 ? 0 : finalAlpha < 0.78 ? 1 : 2;
            const bucket = tier * PALETTE.length + colorId;
            const half = msize * 0.5;
            rectX[rectCount] = x - half;
            rectY[rectCount] = y - half;
            rectS[rectCount] = msize;
            rectNext[rectCount] = bucketHead[bucket];
            bucketHead[bucket] = rectCount++;
          }
        }

        for (let tier = 0; tier < ALPHA_TIERS.length; tier++) {
          context.globalAlpha = ALPHA_TIERS[tier];
          const tierBase = tier * PALETTE.length;
          for (let s = 0; s < sparkColorIds.length; s++) {
            const c = sparkColorIds[s];
            let idx = bucketHead[tierBase + c];
            if (idx === -1) continue;
            context.fillStyle = PALETTE[c];
            context.beginPath();
            while (idx !== -1) {
              const sz = rectS[idx];
              context.rect(rectX[idx], rectY[idx], sz, sz);
              idx = rectNext[idx];
            }
            context.fill();
          }
        }
        context.globalAlpha = 1;
      }

      if (!still) {
        renderCost = renderCost * 0.9 + (performance.now() - renderStarted) * 0.1;
        reportStarted ??= now;
        reportedFrames++;
        if (now - reportStarted >= 1000 && scene) {
          scene.dataset.paintedFps = String(Math.round(reportedFrames * 1000 / (now - reportStarted)));
          scene.dataset.renderMs = renderCost.toFixed(1);
          reportStarted = now;
          reportedFrames = 0;
        }
        slowFrames = renderCost > 5.5 ? slowFrames + 1 : 0;
        if (slowFrames >= 12 && (particleLimit > 180 || budget.fps > 30)) {
          budget = lighterAnimationBudget(budget);
          budgetDirty = true;
          slowFrames = 0;
        }
        frame = requestAnimationFrame(draw);
      }
    }

    function paint() {
      cancelAnimationFrame(frame);
      frame = 0;
      previous = undefined;
      reportStarted = undefined;
      reportedFrames = 0;
      pacer.reset();
      if (scene) scene.dataset.animationState = document.hidden ? "paused-hidden" : !visible ? "paused-offscreen" : reducedMotion.matches ? "static" : "running";
      if (!disposed && measured && visible && !document.hidden) frame = requestAnimationFrame(draw);
    }

    function applyBudget() {
      if (!scene || !surface || !context) return;
      const nextLimit = Math.min(poolSize, budget.particles);
      absorbedParticles *= nextLimit / particleLimit;
      particleLimit = nextLimit;
      sparkLimit = Math.min(sparkPoolSize, budget.sparks);
      const ratio = Math.min(window.devicePixelRatio || 1, budget.pixelRatio);
      const pixelsWide = Math.round(width * ratio);
      const pixelsHigh = Math.round(height * ratio);
      if (surface.width !== pixelsWide || surface.height !== pixelsHigh) {
        surface.width = pixelsWide;
        surface.height = pixelsHigh;
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
      }
      scene.dataset.particleBudget = String(particleLimit);
      scene.dataset.sparkBudget = String(sparkLimit);
      scene.dataset.animationFps = String(budget.fps);
    }

    function measure() {
      if (disposed || !scene || !surface || !context) return;
      width = scene.clientWidth;
      height = scene.clientHeight;
      measured = Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0;
      if (!measured) { paint(); return; }
      cardWidth = incoming.current[0]?.offsetWidth ?? 0;
      const sceneStyles = getComputedStyle(scene);
      const percentage = (name: string, fallback: number) => {
        const value = parseFloat(sceneStyles.getPropertyValue(name));
        return Number.isFinite(value) && value >= 0 && value <= 100 ? value : fallback;
      };
      beam = width * (percentage("--beam", 53) / 100);
      tankCenter = width * (percentage("--tank-center", 86.5) / 100);
      tank.x = tankCenter;
      tank.top = height * 0.27;
      tank.bottom = height * 0.76;
      tank.radius = Math.min(89, width * 0.112);
      tank.rim = Math.min(20, width * 0.035);

      const inletY = (tank.top + tank.bottom) * 0.5;
      const k = height / 472;
      for (let l = 0; l < streamLanes.length; l++) {
        const cfg = streamLanes[l];
        const base = l * 4;
        laneYFlat[base] = height * cfg.startY / 472;
        laneYFlat[base + 1] = height * cfg.cp1Y / 472;
        laneYFlat[base + 2] = height * cfg.cp2Y / 472;
        laneYFlat[base + 3] = inletY + (cfg.endY - 277) * 0.05 * k;
      }

      compact = window.matchMedia("(max-width: 720px)").matches || (navigator.maxTouchPoints > 0 && window.innerWidth < 1024);
      const resizedBudget = animationBudget({ compact, cores: device.hardwareConcurrency, memory: device.deviceMemory, saveData: device.connection?.saveData });
      budget = {
        particles: Math.min(budget.particles, resizedBudget.particles),
        sparks: Math.min(budget.sparks, resizedBudget.sparks),
        fps: Math.min(budget.fps, resizedBudget.fps),
        pixelRatio: Math.min(budget.pixelRatio, resizedBudget.pixelRatio),
      };
      spacing = cardWidth + (width < 600 ? 18 : 42);
      uHit = (spacing - cardWidth) / spacing;
      let low = 0;
      let high = 1;
      for (let iteration = 0; iteration < 18; iteration++) {
        const probe = (low + high) / 2;
        if (warp(probe) < uHit) low = probe;
        else high = probe;
      }
      crossingStart = ((low + high) / 2) * duration;
      applyBudget();
      paint();
    }

    const resize = new ResizeObserver(measure);
    resize.observe(scene);
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      paint();
    });
    visibility.observe(scene);
    reducedMotion.addEventListener("change", measure);
    document.addEventListener("visibilitychange", paint);
    measure();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      visibility.disconnect();
      reducedMotion.removeEventListener("change", measure);
      document.removeEventListener("visibilitychange", paint);
    };
  }, []);

  return (
    <section className={styles.section} aria-label="Database cards become particles that fill the Pollybase reservoir">
      <div className={styles.stage} ref={stage} aria-hidden="true">
        <div className={styles.sources}>
        {cards.map((card, index) => (
          <div className={styles.source} key={card.name} ref={(element) => { incoming.current[index] = element; }}>
            <div className={styles.cardTitle}><Database size={17} /> {card.title}</div>
            <div className={styles.name}>{card.name}</div>
            {fields.map(({ label }, field) => <div className={styles.sourceRow} key={label}><span>{label}</span><b>{card.values[field]}</b></div>)}
          </div>
        ))}
        </div>
        <div className={styles.beam} ref={beamRef} />
        <canvas className={styles.particles} ref={canvas} />
        <div className={styles.reservoirBrand}>
          <Image
            className="brand-image"
            src="/pollybase-wordmark.png"
            alt=""
            width={548}
            height={154}
            sizes="100px"
          />
        </div>
      </div>
    </section>
  );
}
