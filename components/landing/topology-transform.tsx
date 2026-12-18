"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { Database } from "@phosphor-icons/react";
import styles from "./topology-transform.module.css";
import { paintReservoir, paintReservoirGlow, waterColumns, waterRows, type WaterSurface } from "@/lib/landing/reservoir";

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

    const compact = window.matchMedia("(max-width: 720px)").matches || navigator.maxTouchPoints > 0 && window.innerWidth < 1024;
    const particles = Array.from({ length: compact ? 420 : 8200 }, (_, index) => ({
      lane: index % fields.length,
      emission: fract(index * 0.61803399) ** 0.7,
      spread: (fract(index * 0.75487767) + fract(index * 0.43844719) - 1) * 0.5,
      origin: fract(index * 0.31830989) - 0.5,
      flight: minimumFlight + fract(index * 0.41421356) * 0.62,
      size: 0.68 + fract(index * 0.46557123) ** 3 * 2.15,
      drift: fract(index * 0.56984029) * Math.PI * 2,
      brightness: fract(index * 0.85824286),
    }));
    const beamSparks = Array.from({ length: compact ? 50 : 920 }, (_, index) => {
      const incomingSide = hash(index, 1) < 0.45;
      return {
        incomingSide,
        height: hash(index, 2),
        reach: 0.15 + hash(index, 3) ** 1.35 * 0.85,
        phase: hash(index, 4),
        speed: 0.42 + hash(index, 5) * 0.55,
        driftY: (hash(index, 6) - 0.5) * 18,
        size: 1.1 + hash(index, 7) ** 2.1 * 2.1,
        star: hash(index, 8) < 0.16,
        gridSnap: hash(index, 9) < 0.55,
      };
    });

    function draw(now: number) {
      if (!context) return;
      // Cap to ~30fps on phones.
      if (compact && previous !== undefined && now - previous < 32) {
        if (visible) frame = requestAnimationFrame(draw);
        return;
      }
      const still = reducedMotion.matches;
      let delta = 0;
      if (visible && !still && previous !== undefined) {
        delta = (now - previous) / 1000;
        elapsed += delta;
      }
      previous = now;
      const time = still ? 0 : elapsed;
      const cycle = Math.floor(time / duration);
      const phase = time % duration;
      const active = cycle % cards.length;
      const spacing = cardWidth + (width < 600 ? 18 : 42);
      const uHit = (spacing - cardWidth) / spacing;
      // The whole conveyor shares one periodic speed profile: a slow glide that smoothly builds into a fast suction pull.
      const warp = (t: number) => cruiseSpeed * t + suctionBoost * (t / 2 - (Math.sin(2 * Math.PI * (t - suctionPeakShift)) + Math.sin(2 * Math.PI * suctionPeakShift)) / (4 * Math.PI));
      let low = 0;
      let high = 1;
      for (let iteration = 0; iteration < 18; iteration++) {
        const probe = (low + high) / 2;
        if (warp(probe) < uHit) low = probe;
        else high = probe;
      }
      const crossingStart = ((low + high) / 2) * duration;
      const emissionWindow = duration - crossingStart;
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
        card.style.clipPath = cut > 0 ? `inset(0 ${cut * 100}% 0 0)` : "none";
        card.style.visibility = still || cut >= 1 ? "hidden" : "visible";
        card.style.setProperty("--reflection-x", `${beam - cardX}px`);
        card.style.setProperty("--reflection", String(still ? 0 : clamp(1 - Math.max(0, beam - cardX - cardWidth) / 32) * (0.66 + 0.34 * contact)));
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
        for (const particle of particles) {
          const firstArrival = crossingStart + particle.emission * emissionWindow + particle.flight;
          arrivals += Math.max(0, 1 + Math.floor((time - firstArrival) / duration));
        }
        const landed = Math.max(0, arrivals - absorbedParticles);
        absorbedParticles += landed;
        const energy = Math.min(1, landed / 45);
        arrivalGlow += (energy - arrivalGlow) * (1 - Math.exp(-Math.min(delta, 0.05) * 8));
        // Inject motion near the inlet across several depths so wave fronts spread outwards.
        const impact = Math.min(landed * 0.5, 130) * 4.3 * Math.sin(time * 5.3);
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
      const batches = absorbedParticles / particles.length;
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
        const fanScale = Math.min(1, (inletX - beam) / 160);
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
        for (const particle of particles) {
          // Each emission represents a slice passing the line. Let its flight finish across a cycle boundary.
          const birth = crossingStart + particle.emission * emissionWindow;
          const age = time < birth ? -1 : (time - birth) % duration;
          const progress = age / particle.flight;
          if (progress < 0 || progress > 1) continue;
          const targetX = inletX;
          const travel = progress * 0.55 + smooth(progress) * 0.45;
          // Converge at the outer inlet and disappear at the database boundary.
          const approach = clamp(travel);
          // Start as one overlapping cloud. Color bands emerge downstream and converge only near the inlet.
          const separation = 1 - (1 - approach) ** 2.5;
          const gathering = clamp((approach - 0.72) / 0.28);
          const taper = 1 - smooth(gathering);
          const origin = particle.origin * height * 0.76 + streamHeights[particle.lane] * height * 0.18;
          const band = streamHeights[particle.lane] * height * fanScale;
          const drift = Math.sin(approach * 12 + particle.lane * 1.8 + time * 0.85) * 7 * separation * fanScale;
          // Retain the broad streams, then fit every particle inside the small inlet.
          const bandWidth = 18 + (30 * (1 - approach) + 35 * Math.sin(Math.PI * approach * 0.85)) * fanScale;
          const inletWidth = smooth(clamp((1 - approach) / 0.15));
          const grain = particle.spread * bandWidth * inletWidth
            + Math.sin(approach * 14 + particle.drift + time) * separation * 3 * inletWidth;
          const inletSpread = Math.tanh(streamHeights[particle.lane] * 1.6 + particle.spread * 1.8) * (inletRadiusY - particle.size - 1);
          const offset = (origin * (1 - separation) + band * separation + drift) * taper + grain + inletSpread * smooth(gathering);
          const x = beam + (targetX - beam) * travel;
          const arrival = smooth(clamp((approach - 0.92) / 0.08));
          const distanceFromInlet = inletX - x;
          const aperture = inletRadiusY * Math.sqrt(Math.max(0, 1 - Math.min(1, distanceFromInlet / inletRadiusX) ** 2));
          const halfPixel = particle.size / 2;
          const safeOffset = Math.max(0, aperture - halfPixel - 0.75);
          const confinedOffset = Math.max(-safeOffset, Math.min(safeOffset, offset));
          const y = mid + (inletY - mid) * smooth(approach) + offset * (1 - arrival) + confinedOffset * arrival;
          context.globalAlpha = 0.39 + particle.brightness * 0.58;
          context.fillStyle = approach < 0.12 + particle.brightness * 0.27 ? "#6322cf" : fields[particle.lane].color;
          context.fillRect(x, y - halfPixel, particle.size * (1 + approach * 0.28), particle.size);
          if (particle.size > 2.55 && particle.brightness > 0.62) {
            context.globalAlpha *= 0.85;
            context.fillStyle = "#faf4ff";
            context.fillRect(x + 0.45, y - halfPixel + 0.3, particle.size * 0.43, 0.7);
          }
        }

        context.restore();

        // Tight elliptical violet glow cushion behind the sparks so white stars & core pop on a light page.
        context.save();
        const beamTop = height * 0.04;
        const beamBottom = height * 0.96;
        const beamH = beamBottom - beamTop;
        const auraRx = 26 + contact * 8;
        const auraRy = height * 0.45;
        context.translate(beam, mid);
        context.scale(auraRx, auraRy);
        const eAura = context.createRadialGradient(0, 0, 0, 0, 0, 1);
        eAura.addColorStop(0, `rgba(91, 33, 182, ${0.46 + contact * 0.16})`);
        eAura.addColorStop(0.35, `rgba(109, 40, 217, ${0.22 + contact * 0.1})`);
        eAura.addColorStop(0.7, `rgba(124, 58, 237, ${0.06 + contact * 0.04})`);
        eAura.addColorStop(1, "rgba(124, 58, 237, 0)");
        context.fillStyle = eAura;
        context.beginPath();
        context.arc(0, 0, 1, 0, Math.PI * 2);
        context.fill();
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

        // Dynamic sparks & 4-point diamond stars: left side pulls into the beam, right side erupts outward.
        for (const spark of beamSparks) {
          const life = fract(time * spark.speed + spark.phase);
          const vertical = spark.height * 2 - 1;
          const edgeFade = Math.max(0, 1 - Math.abs(vertical) * 0.86);
          if (edgeFade <= 0.02) continue;

          let x: number;
          let y: number;
          let alpha: number;

          if (spark.incomingSide) {
            // Disintegrating pixels & stars pulling from the card into the laser line.
            const maxLeft = 34 + contact * 10;
            const pull = life * life;
            const distFromBeam = (1 - pull) * spark.reach * maxLeft;
            x = beam - distFromBeam;
            y = mid + vertical * height * 0.43 + (1 - pull) * spark.driftY * 0.25;
            if (spark.gridSnap && !spark.star) {
              x = Math.round(x / 3.5) * 3.5;
              y = Math.round(y / 3.5) * 3.5;
            }
            alpha = smooth(clamp(life / 0.28)) * (0.45 + 0.55 * pull) * edgeFade * (0.55 + contact * 0.45);
          } else {
            // Energized sparks & stars streaming outward from the laser line to the right.
            const maxRight = 54 + contact * 18;
            const push = 1 - (1 - life) ** 2.2;
            const distFromBeam = push * spark.reach * maxRight;
            x = beam + distFromBeam;
            y = mid + vertical * height * 0.43 + push * spark.driftY;
            alpha = smooth(clamp(life / 0.14)) * (1 - push * 0.88) * edgeFade * (0.65 + contact * 0.35);
          }

          const absDist = Math.abs(x - beam);
          const inAura = absDist < 14;

          // Soft violet glow halo behind each particle.
          if (!compact) {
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
      if (visible && !still) frame = requestAnimationFrame(draw);
    }

    function paint() {
      cancelAnimationFrame(frame);
      previous = undefined;
      frame = requestAnimationFrame(draw);
    }

    function measure() {
      if (!scene || !surface || !context) return;
      width = scene.clientWidth;
      height = scene.clientHeight;
      cardWidth = incoming.current[0]?.offsetWidth ?? 0;
      const sceneStyles = getComputedStyle(scene);
      beam = width * (parseFloat(sceneStyles.getPropertyValue("--beam")) / 100);
      tankCenter = width * (parseFloat(sceneStyles.getPropertyValue("--tank-center")) / 100);
      const ratio = Math.min(window.devicePixelRatio, compact ? 1 : 2);
      surface.width = Math.round(width * ratio);
      surface.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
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
    measure();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      visibility.disconnect();
      reducedMotion.removeEventListener("change", measure);
    };
  }, []);

  return (
    <section className={styles.section} aria-label="Database cards become particles that fill the Pollybase reservoir">
      <div className={styles.stage} ref={stage} aria-hidden="true">
        {cards.map((card, index) => (
          <div className={styles.source} key={card.name} ref={(element) => { incoming.current[index] = element; }}>
            <div className={styles.cardTitle}><Database size={17} /> {card.title}</div>
            <div className={styles.name}>{card.name}</div>
            {fields.map(({ label }, field) => <div className={styles.sourceRow} key={label}><span>{label}</span><b>{card.values[field]}</b></div>)}
          </div>
        ))}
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
