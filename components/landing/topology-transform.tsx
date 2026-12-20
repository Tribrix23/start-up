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
const minimumFlight = 1.1;
// Periodic conveyor speed: slow glide (cruiseSpeed) plus a raised-cosine suction surge peaking late in each cycle.
const cruiseSpeed = 0.3;
const suctionBoost = 1.4;
const suctionPeakShift = 0.3;
const startingFill = 0.2;
const fillCeiling = 0.72;
const streamHeights = [-0.34, -0.115, 0.12, 0.345];
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const fract = (value: number) => value - Math.floor(value);
const smooth = (value: number) => value * value * (3 - 2 * value);
const hash = (index: number, salt: number) => fract(Math.sin(index * 127.1 + salt * 311.7) * 43758.5453123);
const warp = (t: number) => cruiseSpeed * t + suctionBoost * (t / 2 - (Math.sin(2 * Math.PI * (t - suctionPeakShift)) + Math.sin(2 * Math.PI * suctionPeakShift)) / (4 * Math.PI));

function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, outer: number, inner: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - outer);
  ctx.lineTo(cx + inner, cy - inner);
  ctx.lineTo(cx + outer, cy);
  ctx.lineTo(cx + inner, cy + inner);
  ctx.lineTo(cx, cy + outer);
  ctx.lineTo(cx - inner, cy + inner);
  ctx.lineTo(cx - outer, cy);
  ctx.lineTo(cx - inner, cy - inner);
  ctx.closePath();
  ctx.fill();
}

const streamLanes = [
  { startY: 162, cp1Y: 120, cp2Y: 132, endY: 148, alphaMul: 1, ramp: ["#c4b5fd", "#a78bfa", "#93c5fd", "#7dd3fc", "#60a5fa", "#38bdf8", "#7dd3fc", "#bae6fd"], glowRgb: "96, 165, 250" },
  { startY: 204, cp1Y: 184, cp2Y: 212, endY: 218, alphaMul: 0.96, ramp: ["#f5f3ff", "#e9d5ff", "#d8b4fe", "#c084fc", "#c4b5fd", "#d8b4fe", "#e9d5ff", "#f3e8ff"], glowRgb: "216, 180, 254" },
  { startY: 252, cp1Y: 274, cp2Y: 282, endY: 288, alphaMul: 1, ramp: ["#d8b4fe", "#c084fc", "#e2b8a8", "#f5c07a", "#fbbf24", "#f59e0b", "#fcd34d", "#fde68a"], glowRgb: "251, 191, 36" },
  { startY: 294, cp1Y: 368, cp2Y: 364, endY: 356, alphaMul: 0.98, ramp: ["#c4b5fd", "#94b9b8", "#6ee7b7", "#5eead4", "#34d399", "#10b981", "#34d399", "#a7f3d0"], glowRgb: "52, 211, 153" },
  { startY: 326, cp1Y: 416, cp2Y: 416, endY: 406, alphaMul: 0.68, ramp: ["#c4b5fd", "#c084fc", "#d8a4c8", "#e899b8", "#f472b6", "#fb7185", "#f9a8d4", "#fbcfe8"], glowRgb: "244, 114, 182" },
];

function createGlowSprite(rgb: string, size = 22): HTMLCanvasElement {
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

export default function TopologyTransform() {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const incoming = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    const scene = stage.current;
    const surface = canvas.current;
    const context = surface?.getContext("2d");
    if (!scene || !surface || !context) return;
    const whiteGlow = createGlowSprite("233, 213, 255");
    const laneGlows = streamLanes.map((lane) => createGlowSprite(lane.glowRgb));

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
    let compact = window.matchMedia("(max-width: 720px)").matches || navigator.maxTouchPoints > 0 && window.innerWidth < 1024;
    let budget = animationBudget({ compact, cores: device.hardwareConcurrency, memory: device.deviceMemory, saveData: device.connection?.saveData });
    let particleLimit = budget.particles;
    let sparkLimit = budget.sparks;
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
      return 5 * Math.tanh((front + (back - front) * (row - r)) / 19);
    };

    const particles = Array.from({ length: budget.particles }, (_, index) => {
      const lane = index % fields.length;
      const spread = (fract(index * 0.75487767) + fract(index * 0.43844719) - 1) * 0.5;
      const size = 0.55 + fract(index * 0.46557123) ** 5 * 1.9;
      const drift = fract(index * 0.56984029) * Math.PI * 2;
      return {
      lane,
      emission: fract(index * 0.61803399) ** 0.7,
      spread,
      flight: minimumFlight + fract(index * 0.41421356) * 0.62,
      size,
      sprite: Math.min(2, Math.floor(fract(index * 0.46557123) ** 3 * 3)),
      driftSin: Math.sin(drift),
      driftCos: Math.cos(drift),
      inletSpread: Math.tanh(streamHeights[lane] * 1.6 + spread * 1.8) * (6 - size - 1),
      brightness: fract(index * 0.85824286),
      };
    });
    const poolSize = 2400;
    const sSpeed = new Float32Array(poolSize), sStart = new Float32Array(poolSize), sSize = new Float32Array(poolSize), sAlpha = new Float32Array(poolSize);
    const sG = new Float32Array(poolSize), sJit = new Float32Array(poolSize), sWavePh = new Float32Array(poolSize), sWaveAmp = new Float32Array(poolSize), sBias = new Float32Array(poolSize);
    const sKind = new Uint8Array(poolSize);
    for (let i = 0; i < poolSize; i++) {
      const roll = hash(i, 3);
      const kind = roll < 0.56 ? 0 : roll < 0.84 ? 1 : roll < 0.96 ? 2 : 3;
      sKind[i] = kind;
      sSpeed[i] = 0.16 + hash(i, 1) * 0.22;
      sStart[i] = hash(i, 2);
      sSize[i] = kind === 0 ? 1.5 + hash(i, 4) * 0.8 : kind === 1 ? 2.5 + hash(i, 4) * 1.3 : kind === 2 ? 9 + hash(i, 4) * 6 : 4 + hash(i, 4) * 2;
      sAlpha[i] = kind === 0 ? 0.32 + hash(i, 5) * 0.52 : kind === 1 ? 0.48 + hash(i, 5) * 0.46 : kind === 2 ? 0.52 + hash(i, 5) * 0.36 : 0.74 + hash(i, 5) * 0.24;
      sG[i] = ((hash(i, 6) + hash(i, 7) + hash(i, 8)) / 3 - 0.5) * 2;
      sJit[i] = (hash(i, 9) - 0.5) * 22;
      sWavePh[i] = hash(i, 10) * Math.PI * 2;
      sWaveAmp[i] = 3 + hash(i, 11) * 6.5;
      sBias[i] = (hash(i, 12) - 0.5) * 0.16;
    }
    const beamSparks = Array.from({ length: Math.round(budget.sparks * 1.8) }, (_, index) => {
      const star = hash(index, 8) < 0.055;
      const sizeRoll = hash(index, 7);
      const orb = !star && sizeRoll > 0.78;
      return {
        height: fract(index * 0.61803399),
        phase: hash(index, 4),
        speed: 0.42 + hash(index, 5) * 0.55,
        size: 0.65 + hash(index, 7) ** 2.1 * 1.5,
        star,
        orb,
        msize: orb ? 8.5 + hash(index, 9) * 5.5 : sizeRoll > 0.42 ? 2.4 + hash(index, 10) * 1.3 : 1.6 + hash(index, 11) * 0.9,
        mAlpha: orb ? 0.58 + hash(index, 12) * 0.34 : 0.48 + hash(index, 13) * 0.5,
      };
    });

    function draw(now: number) {
      frame = 0;
      if (disposed || !measured || !context || !visible || document.hidden) return;
      // A bounded paint rate also prevents 120/144Hz screens from multiplying the work.
      if (!reducedMotion.matches && !pacer.due(now, budget.fps)) {
        frame = requestAnimationFrame(draw);
        return;
      }
      const renderStarted = performance.now();
      if (budgetDirty) { applyBudget(); budgetDirty = false; }
      const still = reducedMotion.matches;
      let delta = 0;
      if (visible && !still && previous !== undefined) {
        delta = (now - previous) / 1000;
        // A long main-thread stall must not fling particles across the whole stream.
        elapsed += Math.min(delta, 0.05);
      }
      previous = now;
      const time = still ? 0 : elapsed;
      const cycle = Math.floor(time / duration);
      const phase = time % duration;
      const active = cycle % cards.length;
      const progress = warp(phase / duration);
      const contact = clamp((phase - crossingStart) * 12) * clamp((duration - phase) * 12);
      scene?.style.setProperty("--beam-contact", String(contact));

      incoming.current.forEach((card, index) => {
        if (!card) return;
        const place = (index - active + cards.length) % cards.length;
        // Every card rides the same accelerating timeline, so the whole line speeds up together.
        const u = progress - place;
        const cardX = beam - spacing + progress * spacing - place * spacing;
        const suctionProgress = clamp((u - uHit) / (1 - uHit));
        const cut = clamp((cardX + cardWidth - beam) / cardWidth);
        const squeezeY = 1 - 0.05 * suctionProgress ** 2;
        card.style.transform = `translate3d(${cardX}px, -50%, 0) scaleY(${squeezeY})`;
        card.style.visibility = still || cut >= 1 ? "hidden" : "visible";
      });

      context.clearRect(0, 0, width, height);
      const tank = {
        x: tankCenter,
        top: height * 0.27,
        bottom: height * 0.76,
        radius: Math.min(89, width * 0.112),
        rim: Math.min(20, width * 0.035),
      };
      if (!still) {
        let arrivals = 0;
        for (let index = 0; index < particleLimit; index++) {
          const particle = particles[index];
          arrivals += Math.floor(time / particle.flight + particle.emission);
        }
        const landed = Math.max(0, arrivals - absorbedParticles);
        absorbedParticles += landed;
        const normalizedArrivals = landed * 8200 / particleLimit;
        const energy = Math.min(1, normalizedArrivals / 45);
        arrivalGlow += (energy - arrivalGlow) * (1 - Math.exp(-Math.min(delta, 0.05) * 8));
        // Inject motion near the inlet across several depths so wave fronts spread outwards.
        const impact = Math.min(normalizedArrivals * 0.5, 130) * 4.3 * Math.sin(time * 5.3);
        const impactRow = 7 + Math.sin(time * 2.1) * 2;
        for (let row = 3; row <= 12; row++) {
          const weight = Math.max(0, 1 - Math.abs(row - impactRow) / 5);
          for (let column = 2; column <= 5; column++) {
            velocities[row * waterColumns + column] += impact * weight * (1 - Math.abs(column - 3.5) / 3);
          }
        }
        const steps = Math.ceil(Math.min(delta, 0.05) * (compact ? 90 : 120));
        const dt = steps ? Math.min(delta, 0.05) / steps : 0;
        for (let step = 0; step < steps; step++) {
          for (let row = 0; row < waterRows; row++) {
            for (let column = 0; column < waterColumns; column++) {
              const i = row * waterColumns + column;
              const horizontal = waves[i - Number(column > 0)] + waves[i + Number(column < waterColumns - 1)] - 2 * waves[i];
              const vertical = waves[i - (row > 0 ? waterColumns : 0)] + waves[i + (row < waterRows - 1 ? waterColumns : 0)] - 2 * waves[i];
              const acceleration = horizontal * 1700 + vertical * 1050 - waves[i] * 31 - velocities[i] * 2.25;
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
      // Accumulate across every card cycle, leaving headroom even during long visits.
      const batches = absorbedParticles / particleLimit;
      const fill = still ? 0.45 : startingFill + (fillCeiling - startingFill) * (1 - Math.exp(-batches / 10));
      const level = tank.bottom - (tank.bottom - tank.top) * fill;
      paintReservoir(context, tank, level, water);
      paintReservoirGlow(context, tank, arrivalGlow, time);

      if (!still) {
        const mid = height / 2;
        const inletX = tank.x - tank.radius;
        const inletY = (tank.top + tank.bottom) / 2;
        const inletRadiusX = 3;
        const inletRadiusY = 6;
        context.save();
        context.beginPath();
        context.ellipse(inletX, inletY, inletRadiusX, inletRadiusY, 0, 0, Math.PI * 2);
        context.fillStyle = "#eee5ff66";
        context.strokeStyle = "#a98bd4";
        context.lineWidth = 1;
        context.fill();
        context.stroke();
        context.restore();

        // Five-ribbon particle stream from the beam into the reservoir inlet.
        const k = height / 472;
        const px = Math.max(0.6, k * 1.25);
        const streamSpan = inletX - beam;
        context.save();
        context.beginPath();
        context.rect(0, 0, inletX, height);
        context.clip();
        context.beginPath();
        context.rect(0, 0, inletX - inletRadiusX, height);
        context.ellipse(inletX, inletY, inletRadiusX, inletRadiusY, 0, 0, Math.PI * 2);
        context.clip();
        const streamCount = budget.particles >= 3000 ? Math.min(poolSize, Math.round(particleLimit * 1.4)) : Math.min(poolSize, particleLimit);
        const laneY = streamLanes.map((l) => [height * l.startY / 472, height * l.cp1Y / 472, height * l.cp2Y / 472, inletY + (l.endY - 277) * 0.05 * k]);
        const x1 = beam + streamSpan * 0.34, x2 = beam + streamSpan * 0.68, x0 = beam + 2;
        const rate = compact ? 0.9 : 1;
        for (let index = 0; index < streamCount; index++) {
          const lane = index < streamCount * 0.86 ? index % 4 : 4;
          const cfg = streamLanes[lane];
          const t = fract(time * sSpeed[index] * rate + sStart[index]);
          const fade = Math.min(1, t * 7.5) * Math.min(1, (1 - t) * 5.2);
          const alpha = sAlpha[index] * cfg.alphaMul * fade;
          if (alpha <= 0.03) continue;
          const kind = sKind[index];
          const size = sSize[index] * px;
          const u = 1 - t;
          const spread = (68 * u ** 1.55 + 4.5) * k;
          const ly = laneY[lane];
          const y = u * u * u * ly[0] + 3 * u * u * t * ly[1] + 3 * u * t * t * ly[2] + t * t * t * ly[3]
            + sG[index] * spread + sJit[index] * k * u + Math.sin(t * 7.5 + sWavePh[index]) * u * sWaveAmp[index] * k;
          const x = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * inletX;
          context.globalAlpha = alpha;
          if (kind === 2) {
            context.drawImage(t < 0.34 ? whiteGlow : laneGlows[lane], x - size * 0.5, y - size * 0.5, size, size);
          } else {
            context.fillStyle = cfg.ramp[Math.min(7, Math.max(0, Math.floor((t + sBias[index]) * 7.99)))];
            context.fillRect(x - size * 0.5, y - size * 0.5, size, size);
          }
        }
        context.restore();

        // Flat vertical particle curtain across the beam (glow band itself is CSS).
        const maxLeft = compact ? 18 : 27;
        const maxRight = compact ? 20 : 29;
        for (let index = 0; index < sparkLimit; index++) {
          const spark = beamSparks[index];
          const life = fract(time * spark.speed + spark.phase);
          const vertical = spark.height * 2 - 1;
          const edgeFade = clamp(Math.min(spark.height, 1 - spark.height) / 0.045);
          const star = spark.star;
          const orb = spark.orb;
          const msize = spark.msize * px;
          const mAlpha = spark.mAlpha;

          let x: number;
          let alpha: number;
          if (life < 0.46) {
            const incomingT = life / 0.46;
            const pull = incomingT * incomingT;
            x = beam - (1 - pull) * maxLeft;
            alpha = smooth(clamp(incomingT / 0.16)) * (0.68 + 0.32 * pull) * edgeFade;
          } else {
            const outgoing = (life - 0.46) / 0.54;
            const push = 1 - (1 - outgoing) ** 2;
            x = beam + push * maxRight;
            alpha = (1 - smooth(clamp((outgoing - 0.65) / 0.35))) * (1 - push * 0.3) * edgeFade;
          }
          const y = mid + vertical * height * 0.44;
          const absDist = Math.abs(x - beam);
          const inCore = absDist < 10;
          const finalAlpha = mAlpha * alpha * (0.86 + contact * 0.14);
          if (finalAlpha <= 0.03) continue;
          context.globalAlpha = Math.min(1, finalAlpha);
          if (star) {
            const outer = msize * (inCore ? 2.1 : 1.75);
            context.fillStyle = inCore ? "#ffffff" : "#c084fc";
            drawStar(context, x, y, outer, outer * 0.28);
          } else if (orb) {
            context.drawImage(whiteGlow, x - msize * 0.5, y - msize * 0.5, msize, msize);
          } else {
            context.fillStyle = inCore ? (msize > 2.6 * px ? "#ffffff" : "#f3e8ff") : absDist < 18 ? "#c084fc" : "#a78bfa";
            context.fillRect(x - msize * 0.5, y - msize * 0.5, msize, msize);
          }
        }
        context.globalAlpha = 1;
      }
      if (!still) {
        renderCost = renderCost * 0.9 + (performance.now() - renderStarted) * 0.1;
        // Low-frequency diagnostics allow checking real playback without per-frame DOM writes.
        reportStarted ??= now;
        reportedFrames++;
        if (now - reportStarted >= 1000 && scene) {
          scene.dataset.paintedFps = String(Math.round(reportedFrames * 1000 / (now - reportStarted)));
          scene.dataset.renderMs = renderCost.toFixed(1);
          reportStarted = now;
          reportedFrames = 0;
        }
        // Loading, dev tooling and browser scheduling can delay a callback even
        // when this canvas is inexpensive. Downshift only for sustained drawing cost.
        slowFrames = renderCost > 8 ? slowFrames + 1 : 0;
        if (slowFrames >= 20 && particleLimit > 240) {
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
      const nextLimit = Math.min(particles.length, budget.particles);
      absorbedParticles *= nextLimit / particleLimit;
      particleLimit = nextLimit;
      sparkLimit = Math.min(beamSparks.length, Math.round(budget.sparks * (budget.particles >= 3000 ? 1.8 : 1)));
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
      // Styles can be temporarily unavailable while a route transition detaches the scene.
      const percentage = (name: string, fallback: number) => {
        const value = parseFloat(sceneStyles.getPropertyValue(name));
        return Number.isFinite(value) && value >= 0 && value <= 100 ? value : fallback;
      };
      beam = width * (percentage("--beam", 53) / 100);
      tankCenter = width * (percentage("--tank-center", 86.5) / 100);
      compact = window.matchMedia("(max-width: 720px)").matches || navigator.maxTouchPoints > 0 && window.innerWidth < 1024;
      const resizedBudget = animationBudget({ compact, cores: device.hardwareConcurrency, memory: device.deviceMemory, saveData: device.connection?.saveData });
      // Resizing must never undo an automatic downshift on a struggling device.
      budget = { particles: Math.min(budget.particles, resizedBudget.particles), sparks: Math.min(budget.sparks, resizedBudget.sparks), fps: Math.min(budget.fps, resizedBudget.fps), pixelRatio: Math.min(budget.pixelRatio, resizedBudget.pixelRatio) };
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
        <div className={styles.beam} />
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




