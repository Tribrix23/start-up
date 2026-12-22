"use client";

import { useEffect, useRef } from "react";
// Philippines dots sampled from Natural Earth's public-domain 1:50m country polygons.
// Source: https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_0_countries.geojson
import points from "@/lib/auth/philippines-points.json";
import { FramePacer } from "@/lib/landing/particle-flow";
import styles from "./philippines-network.module.css";

const project = (longitude: number, latitude: number) => ({
  x: (longitude - 116.8) / 10.4 * 600,
  y: (21.4 - latitude) / 17 * 1000,
});

const regions = [
  project(120.9842, 14.5995), // Manila
  project(120.596, 16.4023), // Baguio
  project(120.5936, 18.1989), // Laoag
  project(123.734, 13.1391), // Legazpi
  project(118.738, 9.7392), // Puerto Princesa
  project(122.5621, 10.7202), // Iloilo
  project(123.8854, 10.3157), // Cebu
  project(125, 11.244), // Tacloban
  project(124.6319, 8.4542), // Cagayan de Oro
  project(125.6131, 7.0731), // Davao
  project(122.079, 6.9214), // Zamboanga
  project(125.5436, 8.9475), // Butuan
  project(125.1716, 6.1164), // General Santos
  project(122.9563, 10.684), // Bacolod, Negros Occidental (Bacolod City CLUP coordinates)
];

// Precompute static route geometry once at module load instead of every frame.
const routes = [[0, 1], [1, 2], [0, 3], [0, 4], [3, 7], [5, 13], [13, 6], [6, 7], [6, 8], [8, 9], [9, 10], [8, 11], [4, 5], [9, 12]].map(([from, to], index) => {
  const source = regions[from];
  const destination = regions[to];
  const dx = destination.x - source.x;
  const dy = destination.y - source.y;
  const distance = Math.hypot(dx, dy);
  const bend = Math.min(32, distance * 0.13) * (index % 2 ? 1 : -1);
  return {
    source,
    destination,
    controlX: (source.x + destination.x) / 2 - (dy / distance) * bend,
    controlY: (source.y + destination.y) / 2 + (dx / distance) * bend,
    cycleLength: 7.5 + index * 0.31,
    phaseOffset: index * 0.173,
    flightDuration: 2.25 + Math.min(distance / 1100, 0.65),
  };
});

// Flatten land points into typed arrays and precompute spatial phase for zero-allocation batching.
const pointCount = points.length;
const pointX = new Float32Array(pointCount);
const pointY = new Float32Array(pointCount);
const pointPhase = new Float32Array(pointCount);
for (let i = 0; i < pointCount; i++) {
  const [x, y] = points[i];
  pointX[i] = x;
  pointY[i] = y;
  pointPhase[i] = x * 0.012 + y * 0.007;
}

const DOT_STYLES = [
  "rgba(120,116,144,0.29)",
  "rgba(120,116,144,0.33)",
  "rgba(120,116,144,0.36)",
  "rgba(120,116,144,0.40)",
] as const;

export default function PhilippinesNetwork() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const surface = canvas.current;
    const context = surface?.getContext("2d");
    if (!surface || !context) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pacer = new FramePacer();
    const bucketNext = new Int32Array(pointCount);
    const bucketHead = new Int32Array(DOT_STYLES.length);
    let frame = 0;
    let visible = false;
    let previous: number | undefined;
    let time = 0;
    let width = 0;
    let height = 0;
    let targetFps = 45;

    function draw(now: number) {
      frame = 0;
      if (!context || !visible || document.hidden) return;
      if (!motion.matches && !pacer.due(now, targetFps)) {
        frame = requestAnimationFrame(draw);
        return;
      }
      if (previous !== undefined && visible && !motion.matches) time += Math.min((now - previous) / 1000, 0.05);
      previous = now;
      context.clearRect(0, 0, width, height);
      const scale = Math.min(width / 720, height / 1120);
      const left = (width - 600 * scale) / 2;
      const top = (height - 1000 * scale) / 2;
      context.save();
      context.translate(left, top);
      context.scale(scale, scale);

      // Batch all land dots into 4 fill passes instead of one fillStyle + fill() per point.
      bucketHead.fill(-1);
      const tShift = time * 0.3;
      for (let i = 0; i < pointCount; i++) {
        const shimmer = 0.5 + 0.5 * Math.sin(pointPhase[i] - tShift);
        const bucket = Math.min(3, (shimmer * 4) | 0);
        bucketNext[i] = bucketHead[bucket];
        bucketHead[bucket] = i;
      }
      for (let b = 0; b < DOT_STYLES.length; b++) {
        let idx = bucketHead[b];
        if (idx === -1) continue;
        context.fillStyle = DOT_STYLES[b];
        context.beginPath();
        while (idx !== -1) {
          const x = pointX[idx];
          const y = pointY[idx];
          context.moveTo(x + 1.65, y);
          context.arc(x, y, 1.65, 0, Math.PI * 2);
          idx = bucketNext[idx];
        }
        context.fill();
      }

      if (!motion.matches) {
        const impactDuration = 1.15;
        const departure = 0.65;
        for (let r = 0; r < routes.length; r++) {
          const route = routes[r];
          const cyclePos = time / route.cycleLength + route.phaseOffset;
          const cycle = Math.floor(cyclePos);
          const phase = (cyclePos - cycle) * route.cycleLength;
          const age = phase - departure;
          if (age < 0 || age > route.flightDuration + impactDuration) continue;

          const reverse = (cycle & 1) === 1;
          const { source, destination, controlX, controlY, flightDuration } = route;
          const flightX = (elapsed: number) => {
            const fraction = Math.max(0, Math.min(1, elapsed / flightDuration));
            const accelerated = fraction ** 1.8;
            const p = reverse ? 1 - accelerated : accelerated;
            const inv = 1 - p;
            return inv * inv * source.x + 2 * inv * p * controlX + p * p * destination.x;
          };
          const flightY = (elapsed: number) => {
            const fraction = Math.max(0, Math.min(1, elapsed / flightDuration));
            const accelerated = fraction ** 1.8;
            const p = reverse ? 1 - accelerated : accelerated;
            const inv = 1 - p;
            return inv * inv * source.y + 2 * inv * p * controlY + p * p * destination.y;
          };

          const impactAge = Math.max(0, age - flightDuration);
          const trailFade = Math.min(1, age / 0.16) * Math.max(0, 1 - impactAge / 0.8);
          const headTime = Math.min(age, flightDuration);

          // Sample 16 trail segments instead of 32 for half the stroke calls with identical visual taper.
          context.lineWidth = 1.25;
          for (let segment = 0; segment < 16; segment++) {
            const recent = headTime - segment * 0.038;
            if (recent < 0) break;
            const prevTime = Math.max(0, recent - 0.038);
            context.beginPath();
            context.moveTo(flightX(recent), flightY(recent));
            context.lineTo(flightX(prevTime), flightY(prevTime));
            context.strokeStyle = `rgba(130,89,218,${((1 - segment / 16) ** 1.6 * 0.75 * trailFade).toFixed(3)})`;
            context.stroke();
          }

          const px = flightX(headTime);
          const py = flightY(headTime);
          if (age < flightDuration) {
            context.beginPath();
            context.arc(px, py, 4.5, 0, Math.PI * 2);
            context.fillStyle = "rgba(144,103,227,0.12)";
            context.fill();
            context.beginPath();
            context.arc(px, py, 2.2, 0, Math.PI * 2);
            context.fillStyle = "#9264db";
            context.fill();
          } else {
            const impact = impactAge / impactDuration;
            context.beginPath();
            context.arc(px, py, 3 + impact * 20, 0, Math.PI * 2);
            context.strokeStyle = `rgba(131,83,220,${((1 - impact) ** 2 * 0.65).toFixed(3)})`;
            context.lineWidth = 1.2;
            context.stroke();

            // Squared-distance reject skips ~99% of points before calling Math.sqrt.
            const wavefront = 7 + impact * 28;
            for (let i = 0; i < pointCount; i++) {
              const dx = pointX[i] - px;
              const dy = pointY[i] - py;
              const distSq = dx * dx + dy * dy;
              if (distSq > 1089) continue;
              const glow = Math.max(0, 1 - Math.abs(Math.sqrt(distSq) - wavefront) / 13) * (1 - impact);
              if (glow < 0.04) continue;
              context.beginPath();
              context.arc(pointX[i], pointY[i], 1.6, 0, Math.PI * 2);
              context.fillStyle = `rgba(140,91,228,${(glow * 0.88).toFixed(3)})`;
              context.fill();
            }
          }
        }
      }

      for (let index = 0; index < regions.length; index++) {
        const region = regions[index];
        const highlighted = index === 13;
        const pulse = motion.matches ? 0.3 : (time * 0.22 + index * 0.17) % 1;
        context.beginPath();
        context.arc(region.x, region.y, 3 + pulse * (highlighted ? 9 : 5), 0, Math.PI * 2);
        context.strokeStyle = `rgba(136,96,211,${((1 - pulse) * (highlighted ? 0.5 : 0.2)).toFixed(3)})`;
        context.stroke();
        context.beginPath();
        context.arc(region.x, region.y, highlighted ? 3 : 2.1, 0, Math.PI * 2);
        context.fillStyle = "#8b65cc";
        context.fill();
      }
      context.restore();
      if (visible && !motion.matches && !document.hidden) frame = requestAnimationFrame(draw);
    }

    function paint() {
      cancelAnimationFrame(frame);
      frame = 0;
      previous = undefined;
      pacer.reset();
      if (visible && !document.hidden) frame = requestAnimationFrame(draw);
    }
    const resize = new ResizeObserver(() => {
      if (!surface || !context) return;
      width = surface.clientWidth;
      height = surface.clientHeight;
      const compact = window.innerWidth < 900;
      targetFps = compact ? 30 : 45;
      const ratio = Math.min(window.devicePixelRatio || 1, compact ? 1 : 1.5);
      surface.width = Math.round(width * ratio);
      surface.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      paint();
    });
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; paint(); });
    resize.observe(surface);
    observer.observe(surface);
    motion.addEventListener("change", paint);
    document.addEventListener("visibilitychange", paint);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      observer.disconnect();
      motion.removeEventListener("change", paint);
      document.removeEventListener("visibilitychange", paint);
    };
  }, []);

  return <div className={styles.network}>
    <div className={styles.heading}><span>INFRASTRUCTURE WITHOUT BOUNDARIES</span><h2>Your databases. Connected everywhere.</h2><p>One control plane, across providers and regions.</p></div>
    <canvas ref={canvas} role="img" aria-label="Animated dotted map of the Philippines with connections across Luzon, Visayas, and Mindanao" />
  </div>;
}
