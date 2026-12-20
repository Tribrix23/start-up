export type Reservoir = { x: number; top: number; bottom: number; radius: number; rim: number };
export const surfaceSamples = 32;
export const waterColumns = 30;
export const waterRows = 18;
export type WaterSurface = (x: number, depth: number) => number;

function validReservoir(tank: Reservoir) {
  const { x, top, bottom, radius, rim } = tank;
  return [x, top, bottom, radius, rim, x - radius, x + radius, top - rim, bottom + rim].every(Number.isFinite)
    && radius > 0 && rim > 0 && bottom > top;
}

export function paintReservoirGlow(ctx: CanvasRenderingContext2D, tank: Reservoir, strength: number, time: number) {
  if (!validReservoir(tank) || !Number.isFinite(strength) || !Number.isFinite(time) || strength < 0.01) return;
  const { x, top, bottom, radius, rim } = tank;
  const pulse = strength * (0.76 + 0.24 * Math.sin(time * 3.2));
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.strokeStyle = "#b28aef";
  ctx.lineWidth = 1.25;
  ctx.shadowColor = "#a36bf1";
  ctx.shadowBlur = 7;
  ctx.beginPath();
  ctx.moveTo(x - radius, top);
  ctx.lineTo(x - radius, bottom);
  ctx.ellipse(x, bottom, radius, rim, 0, Math.PI, 0, true);
  ctx.lineTo(x + radius, top);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x, top, radius, rim, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function paintReservoir(ctx: CanvasRenderingContext2D, tank: Reservoir, level: number, water: WaterSurface) {
  if (!validReservoir(tank) || !Number.isFinite(level) || !Number.isFinite(level - tank.rim) || !Number.isFinite(level + tank.rim)) return;
  const { x, top, bottom, radius, rim } = tank;
  const left = x - radius;
  const right = x + radius;
  const surfaceY = (position: number, depth: number) => level + depth * rim * 0.73 + water(position, depth);
  const sample = (index: number, edge: number) => {
    const position = (index / surfaceSamples) * 2 - 1;
    const depth = edge * Math.sqrt(Math.max(0, 1 - position * position));
    ctx.lineTo(x + radius * position, surfaceY(position, depth));
  };
  const wall = ctx.createLinearGradient(left, 0, right, 0);
  wall.addColorStop(0, "#eee9ff");
  wall.addColorStop(0.23, "#faf8ff");
  wall.addColorStop(0.7, "#f5f2ff");
  wall.addColorStop(1, "#e8e1ff");

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.ellipse(x, top, radius, rim, 0, Math.PI, 0);
  ctx.lineTo(right, bottom);
  ctx.ellipse(x, bottom, radius, rim, 0, 0, Math.PI);
  ctx.closePath();
  ctx.fillStyle = wall;
  ctx.fill();
  ctx.clip();

  const liquid = ctx.createLinearGradient(x, level - rim, x, bottom + rim);
  liquid.addColorStop(0, "#bca7ff");
  liquid.addColorStop(0.48, "#885ff0");
  liquid.addColorStop(1, "#5032bb");
  ctx.beginPath();
  ctx.moveTo(left, surfaceY(-1, 0));
  for (let index = 1; index <= surfaceSamples; index++) sample(index, 1);
  ctx.lineTo(right, bottom + rim);
  ctx.lineTo(left, bottom + rim);
  ctx.closePath();
  ctx.fillStyle = liquid;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(left, surfaceY(-1, 0));
  for (let index = 1; index <= surfaceSamples; index++) sample(index, -1);
  for (let index = surfaceSamples - 1; index >= 0; index--) sample(index, 1);
  ctx.closePath();
  const surface = ctx.createLinearGradient(x, level - rim, x, level + rim);
  surface.addColorStop(0, "#e6dcff");
  surface.addColorStop(0.6, "#c6b5ff");
  surface.addColorStop(1, "#a385fa");
  ctx.fillStyle = surface;
  ctx.fill();
  ctx.strokeStyle = "#e1d5ff";
  ctx.stroke();
  // Highlights follow different depths through the water instead of tilting as a single sheet.
  ctx.save();
  ctx.clip();
  for (const depth of [-0.57, -0.12, 0.44]) {
    ctx.beginPath();
    const span = Math.sqrt(1 - depth * depth) * 0.93;
    for (let index = 0; index <= surfaceSamples; index++) {
      const position = (index / surfaceSamples * 2 - 1) * span;
      const y = surfaceY(position, depth);
      if (index === 0) ctx.moveTo(x + radius * position, y);
      else ctx.lineTo(x + radius * position, y);
    }
    const sheen = ctx.createLinearGradient(left, 0, right, 0);
    sheen.addColorStop(0, "#fff0");
    sheen.addColorStop(0.35, "#fff9");
    sheen.addColorStop(0.7, "#fff5");
    sheen.addColorStop(1, "#fff0");
    ctx.strokeStyle = sheen;
    ctx.stroke();
  }
  ctx.restore();

  for (const band of [0.34, 0.67, 1]) {
    ctx.beginPath();
    ctx.ellipse(x, top + (bottom - top) * band, radius, rim, 0, 0, Math.PI);
    ctx.strokeStyle = "#9986cb88";
    ctx.stroke();
  }
  ctx.fillStyle = "#ffffff72";
  ctx.fillRect(left + radius * 0.18, top, radius * 0.12, bottom - top);
  ctx.restore();
  ctx.strokeStyle = "#a795d1";
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(left, bottom);
  ctx.ellipse(x, bottom, radius, rim, 0, Math.PI, 0, true);
  ctx.lineTo(right, top);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x, top, radius, rim, 0, 0, Math.PI * 2);
  ctx.stroke();
}

