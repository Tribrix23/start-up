const cellWidth = 12;
const cellHeight = 8;
const scale = 2;
const sizes = [0.7, 1.2, 2.2];
const colors = ["#1649b7", "#5823bd", "#9a4707", "#006958"];
let cachedAtlas: HTMLCanvasElement | undefined;

// Shared by scene mounts: 12 tiny, transparent sprites, with trails baked in.
// No frame history or full-size canvas copies are retained.
export function particleAtlas() {
  if (cachedAtlas) return cachedAtlas;
  const atlas = document.createElement("canvas");
  atlas.width = cellWidth * sizes.length * scale;
  atlas.height = cellHeight * colors.length * scale;
  const context = atlas.getContext("2d");
  if (!context) return;
  context.scale(scale, scale);
  colors.forEach((color, lane) => sizes.forEach((size, variant) => {
    const x = variant * cellWidth + 7;
    const y = lane * cellHeight + cellHeight / 2;
    context.fillStyle = color;
    context.globalAlpha = 0.18;
    context.fillRect(x - 6, y - 0.3, 6, 0.6);
    context.globalAlpha = 1;
    context.fillRect(x, y - size / 2, size * 1.15, size);
  }));
  cachedAtlas = atlas;
  return atlas;
}

export function paintParticle(context: CanvasRenderingContext2D, atlas: HTMLCanvasElement, lane: number, variant: number, x: number, y: number) {
  context.drawImage(atlas, variant * cellWidth * scale, lane * cellHeight * scale, cellWidth * scale, cellHeight * scale, x - 7, y - cellHeight / 2, cellWidth, cellHeight);
}
