"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { Database } from "@phosphor-icons/react";
import styles from "./topology-transform.module.css";
import { paintReservoir, waterColumns, waterRows, type WaterSurface } from "@/lib/landing/reservoir";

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
const startingFill = 0.2;
const fillCeiling = 0.72;
const streamHeights = [-0.34, -0.115, 0.12, 0.345];
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const fract = (value: number) => value - Math.floor(value);
const smooth = (value: number) => value * value * (3 - 2 * value);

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

    const particles = Array.from({ length: 8200 }, (_, index) => ({
      lane: index % fields.length,
      emission: fract(index * 0.61803399),
      spread: (fract(index * 0.75487767) + fract(index * 0.43844719) - 1) * 0.5,
      origin: fract(index * 0.31830989) - 0.5,
      flight: minimumFlight + fract(index * 0.41421356) * 0.62,
      size: 0.68 + fract(index * 0.46557123) ** 3 * 2.15,
      drift: fract(index * 0.56984029) * Math.PI * 2,
      brightness: fract(index * 0.85824286),
    }));
    const beamSparks = Array.from({ length: 870 }, (_, index) => ({
      height: fract(index * 0.61803399),
      distance: (fract(index * 0.75487767) - 0.5) * 2,
      phase: fract(index * 0.41421356),
      size: 0.6 + fract(index * 0.38196601) ** 2 * 1.65,
      glint: index % 29 === 0,
    }));

    function draw(now: number) {
      if (!context) return;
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
      // Move one full card spacing per cycle so the next card inherits the same motion.
      const lead = beam - spacing + (phase / duration) * spacing;
      const crossingStart = ((spacing - cardWidth) / spacing) * duration;
      const emissionWindow = duration - crossingStart;
      const contact = clamp((phase - crossingStart) * 12) * clamp((duration - phase) * 12);
      scene?.style.setProperty("--beam-contact", String(contact));

      incoming.current.forEach((card, index) => {
        if (!card) return;
        const place = (index - active + cards.length) % cards.length;
        const x = lead - place * spacing;
        const cut = clamp((x + cardWidth - beam) / cardWidth);
        card.style.transform = `translate3d(${x}px, -50%, 0)`;
        card.style.clipPath = cut > 0 ? `inset(0 ${cut * 100}% 0 0)` : "none";
        card.style.visibility = still ? "hidden" : "visible";
        card.style.setProperty("--reflection-x", `${beam - x}px`);
        card.style.setProperty("--reflection", String(still ? 0 : clamp(1 - Math.max(0, beam - x - cardWidth) / 32) * (0.66 + 0.27 * contact)));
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
        // Inject motion near the inlet across several depths so wave fronts spread outwards.
        const impact = Math.min(landed * 0.5, 130) * 4.3 * Math.sin(time * 5.3);
        const impactRow = 7 + Math.sin(time * 2.1) * 2;
        for (let row = 3; row <= 12; row++) {
          const weight = Math.max(0, 1 - Math.abs(row - impactRow) / 5);
          for (let column = 2; column <= 5; column++) {
            velocities[row * waterColumns + column] += impact * weight * (1 - Math.abs(column - 3.5) / 3);
          }
        }
        const steps = Math.ceil(Math.min(delta, 0.05) * 120);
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
        waves.fill(0);
        velocities.fill(0);
      }
      // Accumulate across every card cycle, leaving headroom even during long visits.
      const batches = absorbedParticles / particles.length;
      const fill = still ? 0.45 : startingFill + (fillCeiling - startingFill) * (1 - Math.exp(-batches / 10));
      const level = tank.bottom - (tank.bottom - tank.top) * fill;
      paintReservoir(context, tank, level, water);

      if (!still) {
        const mid = height / 2;
        const inletX = tank.x - tank.radius;
        const inletY = (tank.top + tank.bottom) / 2;
        const fanScale = Math.min(1, (inletX - beam) / 160);
        context.beginPath();
        context.ellipse(inletX, inletY, 3.5, 6, 0, 0, Math.PI * 2);
        context.fillStyle = "#d9ccff";
        context.fill();
        context.strokeStyle = "#9775d9";
        context.stroke();

        for (const particle of particles) {
          // Each emission represents a slice passing the line. Let its flight finish across a cycle boundary.
          const birth = crossingStart + particle.emission * emissionWindow;
          const age = time < birth ? -1 : (time - birth) % duration;
          const progress = age / particle.flight;
          if (progress < 0 || progress > 1.16) continue;
          const targetX = inletX + tank.radius * (0.29 + particle.lane * 0.09 + particle.spread * 0.12);
          const localLevel = level + water((targetX - tank.x) / tank.radius, 0);
          if (progress > 1) {
            if (particle.size > 2.25) {
              const ripple = (progress - 1) / 0.16;
              context.globalAlpha = (1 - ripple) * 0.56;
              context.strokeStyle = "#fff";
              context.beginPath();
              context.ellipse(targetX, localLevel, 2 + ripple * 12, 0.8 + ripple * 3, 0, 0, Math.PI * 2);
              context.stroke();
            }
            continue;
          }
          const travel = progress * 0.55 + smooth(progress) * 0.45;
          // Converge at the side inlet before dispersing just inside the liquid.
          const entry = (inletX - beam) / (targetX - beam);
          const approach = clamp(travel / entry);
          const mixing = clamp((travel - entry) / (1 - entry));
          // Start as one overlapping cloud. Color bands emerge downstream and converge only near the inlet.
          const separation = 1 - (1 - approach) ** 2.5;
          const gathering = clamp((approach - 0.72) / 0.28);
          const taper = 1 - smooth(gathering);
          const origin = particle.origin * height * 0.76 + streamHeights[particle.lane] * height * 0.18;
          const band = streamHeights[particle.lane] * height * fanScale;
          const drift = Math.sin(approach * 12 + particle.lane * 1.8 + time * 0.85) * 7 * separation * fanScale;
          // Keep each band full through the bend. Only pinch its width at the mouth of the inlet.
          const bandWidth = 18 + (30 * (1 - approach) + 35 * Math.sin(Math.PI * approach * 0.85)) * fanScale;
          const inletWidth = smooth(clamp((1 - approach) / 0.15));
          const grain = particle.spread * bandWidth * inletWidth
            + Math.sin(approach * 14 + particle.drift + time) * separation * 3 * inletWidth;
          const offset = (origin * (1 - separation) + band * separation + drift) * taper + grain;
          const x = beam + (targetX - beam) * travel;
          const y = mid + (inletY - mid) * smooth(approach) + offset
            + smooth(mixing) * (localLevel + 6 - inletY);
          context.globalAlpha = (0.39 + particle.brightness * 0.58) * (1 - 0.8 * mixing);
          context.fillStyle = approach < 0.12 + particle.brightness * 0.27 ? "#6322cf" : fields[particle.lane].color;
          context.fillRect(x, y, particle.size * (1 + approach * 0.28), particle.size);
          if (particle.size > 2.55 && particle.brightness > 0.62) {
            context.globalAlpha *= 0.85;
            context.fillStyle = "#faf4ff";
            context.fillRect(x + 0.45, y + 0.3, particle.size * 0.43, 0.7);
          }
        }

        // The beam sheds tiny sparks along its full height as the card crosses it.
        for (const spark of beamSparks) {
          const life = fract(time * (spark.glint ? 0.55 : 0.95) + spark.phase);
          const vertical = spark.height * 2 - 1;
          const spread = 8 + (28 + 10 * contact) * life;
          const x = beam + spark.distance * Math.abs(spark.distance) * spread + life * 4;
          const y = mid + vertical * height * 0.43 + (life - 0.5) * 10;
          const glow = Math.sin(Math.PI * life) * (1 - Math.abs(vertical) * 0.65);
          context.globalAlpha = glow * (0.63 + contact * 0.36);
          context.fillStyle = spark.size > 1.65 ? "#9859f3" : "#6322cf";
          context.fillRect(x, y, spark.size, spark.size);
          if (spark.glint) {
            context.globalAlpha = glow * (0.3 + contact * 0.4);
            context.fillStyle = "#9871ed";
            context.fillRect(x - 5 - contact * 8, y, 11 + contact * 16, 0.8);
            context.fillRect(x, y - 3, 0.8, 7);
            context.fillStyle = "#fff";
            context.fillRect(x, y, 1.3, 1.3);
          }
        }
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
      beam = width * (width < 600 ? 0.45 : 0.53);
      tankCenter = width * (parseFloat(getComputedStyle(scene).getPropertyValue("--tank-center")) / 100);
      const ratio = Math.min(window.devicePixelRatio, 2);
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
