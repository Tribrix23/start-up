"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { Database } from "@phosphor-icons/react";
import styles from "./topology-transform.module.css";
import { paintReservoir, paintReservoirGlow, waterColumns, waterRows, type WaterSurface } from "@/lib/landing/reservoir";
import { animationBudget, lighterAnimationBudget } from "@/lib/landing/animation-budget";
import { particleAtlas, paintParticle } from "@/lib/landing/particle-atlas";
import { buildParticleFlow, flowSamples, flowStride, sampleFlow, FramePacer } from "@/lib/landing/particle-flow";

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

export default function TopologyTransform() {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const incoming = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    const scene = stage.current;
    const surface = canvas.current;
    const context = surface?.getContext("2d");
    if (!scene || !surface || !context) return;
    const atlas = particleAtlas();

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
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
    let flow = new Float32Array(0);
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
    const beamSparks = Array.from({ length: budget.sparks }, (_, index) => {
      return {
        height: fract(index * 0.61803399),
        phase: hash(index, 4),
        speed: 0.42 + hash(index, 5) * 0.55,
        size: 0.65 + hash(index, 7) ** 2.1 * 1.5,
        star: hash(index, 8) < 0.06,
      };
    });

    function draw(now: number) {
      frame = 0;
      if (!context || !visible || document.hidden) return;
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
        const driftSin = Math.sin(time * 0.45);
        const driftCos = Math.cos(time * 0.45);
        const grainSin = Math.sin(time * 0.5);
        const grainCos = Math.cos(time * 0.5);
        context.save();
        context.beginPath();
        context.ellipse(inletX, inletY, inletRadiusX, inletRadiusY, 0, 0, Math.PI * 2);
        context.fillStyle = "#eee5ff66";
        context.strokeStyle = "#a98bd4";
        context.lineWidth = 1;
        context.fill();
        context.stroke();
        context.restore();

        // Keep the incoming stream outside the reservoir, including each pixel's width.
        context.save();
        context.beginPath();
        context.rect(0, 0, inletX, height);
        context.clip();
        // At the wall, clip the entire pixel (not just its center) to the inlet.
        context.beginPath();
        context.rect(0, 0, inletX - inletRadiusX, height);
        context.ellipse(inletX, inletY, inletRadiusX, inletRadiusY, 0, 0, Math.PI * 2);
        context.clip();
        for (let index = 0; index < particleLimit; index++) {
          const particle = particles[index];
          // Stagger full-lifetime loops: the whole pool is visible from the first frame,
          // without the empty gaps caused by emitting only during part of a card cycle.
          const progress = fract(time / particle.flight + particle.emission);
          const sample = progress * flowSamples;
          const segment = Math.min(flowSamples - 1, Math.floor(sample));
          const mix = sample - segment;
          const start = (particle.lane * (flowSamples + 1) + segment) * flowStride;
          // Linear interpolation keeps motion continuous between cached samples.
          const grainPhaseSin = particle.driftSin * grainCos + particle.driftCos * grainSin;
          const grainPhaseCos = particle.driftCos * grainCos - particle.driftSin * grainSin;
          const offset = sampleFlow(flow, start, mix, 2) + particle.spread * sampleFlow(flow, start, mix, 3)
            + sampleFlow(flow, start, mix, 4) * driftCos + sampleFlow(flow, start, mix, 5) * driftSin
            + sampleFlow(flow, start, mix, 6) * grainPhaseCos + sampleFlow(flow, start, mix, 7) * grainPhaseSin
            + particle.inletSpread * sampleFlow(flow, start, mix, 8);
          const x = sampleFlow(flow, start, mix, 0);
          const arrival = sampleFlow(flow, start, mix, 9);
          const halfPixel = particle.size / 2;
          const safeOffset = Math.max(0, sampleFlow(flow, start, mix, 10) - halfPixel - 0.75);
          const confinedOffset = Math.max(-safeOffset, Math.min(safeOffset, offset));
          const y = sampleFlow(flow, start, mix, 1) + offset * (1 - arrival) + confinedOffset * arrival;
          context.globalAlpha = 0.32 + particle.brightness * 0.6;
          if (atlas) paintParticle(context, atlas, particle.lane, particle.sprite, x, y);
          else {
            context.fillStyle = fields[particle.lane].color;
            context.fillRect(x, y - halfPixel, particle.size, particle.size);
          }
        }

        context.restore();

        // A flat vertical glow supports the full-height particle curtain.
        context.save();
        const beamTop = height * 0.04;
        const beamBottom = height * 0.96;
        const beamH = beamBottom - beamTop;
        const auraWidth = compact ? 16 : 24;
        const eAura = context.createLinearGradient(beam - auraWidth, 0, beam + auraWidth, 0);
        eAura.addColorStop(0, "rgba(124, 58, 237, 0)");
        eAura.addColorStop(0.3, "rgba(124, 58, 237, 0.08)");
        eAura.addColorStop(0.5, `rgba(109, 40, 217, ${0.12 + contact * 0.04})`);
        eAura.addColorStop(0.7, "rgba(124, 58, 237, 0.08)");
        eAura.addColorStop(1, "rgba(124, 58, 237, 0)");
        context.fillStyle = eAura;
        context.fillRect(beam - auraWidth, beamTop, auraWidth * 2, beamH);
        context.restore();

        // Three soft horizontal lens-flare streaks crossing the beam.
        for (let f = 0; f < 3; f++) {
          const flareLife = fract(time * 0.22 + f * 0.33);
          const flareAlpha = Math.sin(Math.PI * flareLife) * (0.24 + contact * 0.2);
          const fy = mid + (f - 1) * height * 0.24;
          const fw = 64 + contact * 24;
          const grad = context.createLinearGradient(beam - fw, fy, beam + fw, fy);
          grad.addColorStop(0, "rgba(109, 40, 217, 0)");
          grad.addColorStop(0.4, `rgba(124, 58, 237, ${flareAlpha})`);
          grad.addColorStop(0.5, `rgba(255, 255, 255, ${Math.min(1, flareAlpha * 1.8)})`);
          grad.addColorStop(0.6, `rgba(124, 58, 237, ${flareAlpha})`);
          grad.addColorStop(1, "rgba(109, 40, 217, 0)");
          context.fillStyle = grad;
          context.fillRect(beam - fw, fy - 0.6, fw * 2, 1.2);
        }

        // Each mote travels through the line: a flat curtain pulls in on the left
        // and releases on the right, without rounding the edges into a cloud.
        for (let index = 0; index < sparkLimit; index++) {
          const spark = beamSparks[index];
          const life = fract(time * spark.speed + spark.phase);
          const vertical = spark.height * 2 - 1;
          const edgeFade = clamp(Math.min(spark.height, 1 - spark.height) / 0.035);

          let x: number;
          let y: number;
          let alpha: number;

          if (life < 0.56) {
            const incoming = life / 0.56;
            const maxLeft = compact ? 20 : 34;
            const pull = incoming * incoming;
            const distFromBeam = (1 - pull) * maxLeft;
            x = beam - distFromBeam;
            y = mid + vertical * height * 0.46;
            alpha = smooth(clamp(incoming / 0.12)) * (0.65 + 0.35 * pull) * edgeFade;
          } else {
            const outgoing = (life - 0.56) / 0.44;
            const maxRight = compact ? 24 : 40;
            const push = 1 - (1 - outgoing) ** 2;
            const distFromBeam = push * maxRight;
            x = beam + distFromBeam;
            y = mid + vertical * height * 0.46;
            alpha = (1 - smooth(clamp((outgoing - 0.65) / 0.35))) * (1 - push * 0.35) * edgeFade;
          }

          const absDist = Math.abs(x - beam);
          const inAura = absDist < 14;

          // Soft violet glow halo behind each particle.
          if (spark.star && !compact) {
            context.globalAlpha = alpha * (inAura ? 0.34 : 0.22);
            context.fillStyle = "#7c3aed";
            const halo = spark.size * 2.6;
            context.fillRect(x - halo * 0.5, y - halo * 0.5, halo, halo);
          }

          if (spark.star) {
            const outer = spark.size * (inAura ? 2.1 : 1.7);
            context.globalAlpha = alpha * 0.55;
            context.fillStyle = "#8b5cf6";
            drawStar(context, x, y, outer * 1.35, outer * 0.36);

            context.globalAlpha = Math.min(1, alpha * 1.15);
            context.fillStyle = inAura ? "#ffffff" : "#6d28d9";
            drawStar(context, x, y, outer, outer * 0.26);
          } else {
            context.globalAlpha = Math.min(1, alpha * 1.05);
            context.fillStyle = inAura
              ? (spark.size > 2 ? "#ffffff" : "#f3e8ff")
              : absDist < 26
              ? "#7c3aed"
              : "#5b21b6";
            context.fillRect(x - spark.size * 0.5, y - spark.size * 0.5, spark.size, spark.size);
          }
        }

        // Razor-sharp tapered laser core painted on top so the line is always crisp and luminous.
        context.globalAlpha = 1;
        const outerCore = context.createLinearGradient(0, beamTop, 0, beamBottom);
        outerCore.addColorStop(0, "rgba(124, 58, 237, 0)");
        outerCore.addColorStop(0.12, "rgba(124, 58, 237, 0.55)");
        outerCore.addColorStop(0.3, "rgba(91, 33, 182, 0.95)");
        outerCore.addColorStop(0.5, "rgba(76, 29, 149, 1)");
        outerCore.addColorStop(0.7, "rgba(91, 33, 182, 0.95)");
        outerCore.addColorStop(0.88, "rgba(124, 58, 237, 0.55)");
        outerCore.addColorStop(1, "rgba(124, 58, 237, 0)");
        context.fillStyle = outerCore;
        context.fillRect(beam - 1.6, beamTop, 3.2, beamH);

        const innerCore = context.createLinearGradient(0, height * 0.09, 0, height * 0.91);
        innerCore.addColorStop(0, "rgba(255, 255, 255, 0)");
        innerCore.addColorStop(0.15, "rgba(243, 232, 255, 0.85)");
        innerCore.addColorStop(0.3, "rgba(255, 255, 255, 1)");
        innerCore.addColorStop(0.7, "rgba(255, 255, 255, 1)");
        innerCore.addColorStop(0.85, "rgba(243, 232, 255, 0.85)");
        innerCore.addColorStop(1, "rgba(255, 255, 255, 0)");
        context.fillStyle = innerCore;
        context.fillRect(beam - 0.75, height * 0.09, 1.5, height * 0.82);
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
      if (visible && !document.hidden) frame = requestAnimationFrame(draw);
    }

    function applyBudget() {
      if (!scene || !surface || !context) return;
      const nextLimit = Math.min(particles.length, budget.particles);
      absorbedParticles *= nextLimit / particleLimit;
      particleLimit = nextLimit;
      sparkLimit = Math.min(beamSparks.length, budget.sparks);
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
      if (!scene || !surface || !context) return;
      width = scene.clientWidth;
      height = scene.clientHeight;
      cardWidth = incoming.current[0]?.offsetWidth ?? 0;
      const sceneStyles = getComputedStyle(scene);
      beam = width * (parseFloat(sceneStyles.getPropertyValue("--beam")) / 100);
      tankCenter = width * (parseFloat(sceneStyles.getPropertyValue("--tank-center")) / 100);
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
      flow = buildParticleFlow(width, height, beam, tankCenter);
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
