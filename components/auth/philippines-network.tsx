"use client";

import { useEffect, useRef } from "react";
// Philippines dots sampled from Natural Earth's public-domain 1:50m country polygons.
// Source: https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_0_countries.geojson
import points from "@/lib/auth/philippines-points.json";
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

// Separate regional links avoid a single source with every route radiating from it.
const routes = [[0, 1], [1, 2], [0, 3], [0, 4], [3, 7], [5, 13], [13, 6], [6, 7], [6, 8], [8, 9], [9, 10], [8, 11], [4, 5], [9, 12]];

export default function PhilippinesNetwork() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const surface = canvas.current;
    const context = surface?.getContext("2d");
    if (!surface || !context) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let visible = false;
    let previous: number | undefined;
    let time = 0;
    let width = 0;
    let height = 0;

    function draw(now: number) {
      if (!context) return;
      if (previous !== undefined && visible && !motion.matches) time += Math.min((now - previous) / 1000, 0.05);
      previous = now;
      context.clearRect(0, 0, width, height);
      const scale = Math.min(width / 720, height / 1120);
      const left = (width - 600 * scale) / 2;
      const top = (height - 1000 * scale) / 2;
      context.save();
      context.translate(left, top);
      context.scale(scale, scale);

      for (const [x, y] of points) {
        const shimmer = 0.5 + 0.5 * Math.sin(x * 0.012 - time * 0.3 + y * 0.007);
        context.fillStyle = `rgba(120,116,144,${0.28 + shimmer * 0.12})`;
        context.beginPath();
        context.arc(x, y, 1.65, 0, Math.PI * 2);
        context.fill();
      }

      routes.forEach(([from, to], index) => {
        const source = regions[from];
        const destination = regions[to];
        const dx = destination.x - source.x;
        const dy = destination.y - source.y;
        const distance = Math.hypot(dx, dy);
        const bend = Math.min(32, distance * 0.13) * (index % 2 ? 1 : -1);
        const control = {
          x: (source.x + destination.x) / 2 - dy / distance * bend,
          y: (source.y + destination.y) / 2 + dx / distance * bend,
        };
        if (motion.matches) return;
        const cycleLength = 7.5 + index * 0.31;
        const cycle = Math.floor(time / cycleLength + index * 0.173);
        const phase = ((time / cycleLength + index * 0.173) % 1) * cycleLength;
        const flightDuration = 2.25 + Math.min(distance / 1100, 0.65);
        const impactDuration = 1.15;
        const departure = 0.65;
        const age = phase - departure;
        if (age < 0 || age > flightDuration + impactDuration) return;

        const reverse = cycle % 2 === 1;
        const flightPosition = (elapsed: number) => {
          const fraction = Math.max(0, Math.min(1, elapsed / flightDuration));
          const accelerated = fraction ** 1.8;
          const p = reverse ? 1 - accelerated : accelerated;
          return {
            x: (1 - p) ** 2 * source.x + 2 * (1 - p) * p * control.x + p ** 2 * destination.x,
            y: (1 - p) ** 2 * source.y + 2 * (1 - p) * p * control.y + p ** 2 * destination.y,
          };
        };

        const impactAge = Math.max(0, age - flightDuration);
        const trailFade = Math.min(1, age / 0.16) * Math.max(0, 1 - impactAge / 0.8);
        const headTime = Math.min(age, flightDuration);
        // Sample the head's earlier positions so the tail grows naturally with speed.
        for (let segment = 0; segment < 32; segment++) {
          const recent = headTime - segment * 0.019;
          if (recent < 0) break;
          const start = flightPosition(recent);
          const end = flightPosition(Math.max(0, recent - 0.019));
          context.beginPath();
          context.moveTo(start.x, start.y);
          context.lineTo(end.x, end.y);
          context.strokeStyle = `rgba(130,89,218,${(1 - segment / 32) ** 1.6 * 0.75 * trailFade})`;
          context.lineWidth = 1.25;
          context.stroke();
        }

        const packet = flightPosition(headTime);
        if (age < flightDuration) {
          context.beginPath();
          context.arc(packet.x, packet.y, 4.5, 0, Math.PI * 2);
          context.fillStyle = "rgba(144,103,227,0.12)";
          context.fill();
          context.beginPath();
          context.arc(packet.x, packet.y, 2.2, 0, Math.PI * 2);
          context.fillStyle = "#9264db";
          context.fill();
        } else {
          const impact = impactAge / impactDuration;
          context.beginPath();
          context.arc(packet.x, packet.y, 3 + impact * 20, 0, Math.PI * 2);
          context.strokeStyle = `rgba(131,83,220,${(1 - impact) ** 2 * 0.65})`;
          context.lineWidth = 1.2;
          context.stroke();

          // Illuminate nearby land dots on arrival, then let the response dissipate.
          for (const [x, y] of points) {
            const radius = Math.hypot(x - packet.x, y - packet.y);
            const wavefront = 7 + impact * 28;
            if (radius > 33) continue;
            const glow = Math.max(0, 1 - Math.abs(radius - wavefront) / 13) * (1 - impact);
            if (glow < 0.04) continue;
            context.beginPath();
            context.arc(x, y, 1.6, 0, Math.PI * 2);
            context.fillStyle = `rgba(140,91,228,${glow * 0.88})`;
            context.fill();
          }
        }
      });

      regions.forEach((region, index) => {
        const highlighted = index === 13;
        const pulse = motion.matches ? 0.3 : (time * 0.22 + index * 0.17) % 1;
        context.beginPath();
        context.arc(region.x, region.y, 3 + pulse * (highlighted ? 9 : 5), 0, Math.PI * 2);
        context.strokeStyle = `rgba(136,96,211,${(1 - pulse) * (highlighted ? 0.5 : 0.2)})`;
        context.stroke();
        context.beginPath();
        context.arc(region.x, region.y, highlighted ? 3 : 2.1, 0, Math.PI * 2);
        context.fillStyle = "#8b65cc";
        context.fill();
      });
      context.restore();
      if (visible && !motion.matches) frame = requestAnimationFrame(draw);
    }

    function paint() { cancelAnimationFrame(frame); previous = undefined; frame = requestAnimationFrame(draw); }
    const resize = new ResizeObserver(() => {
      if (!surface || !context) return;
      width = surface.clientWidth;
      height = surface.clientHeight;
      const ratio = Math.min(window.devicePixelRatio, 2);
      surface.width = Math.round(width * ratio);
      surface.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      paint();
    });
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; paint(); });
    resize.observe(surface);
    observer.observe(surface);
    motion.addEventListener("change", paint);
    return () => { cancelAnimationFrame(frame); resize.disconnect(); observer.disconnect(); motion.removeEventListener("change", paint); };
  }, []);

  return <div className={styles.network}>
    <div className={styles.heading}><span>INFRASTRUCTURE WITHOUT BOUNDARIES</span><h2>Your databases. Connected everywhere.</h2><p>One control plane, across providers and regions.</p></div>
    <canvas ref={canvas} role="img" aria-label="Animated dotted map of the Philippines with connections across Luzon, Visayas, and Mindanao" />
  </div>;
}
