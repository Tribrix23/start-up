import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

test("particle artwork is built once and reused with one draw per particle", () => {
  let creations = 0;
  let rectangles = 0;
  const spriteContext = { scale() {}, fillRect() { rectangles++; } };
  const canvas = { width: 0, height: 0, getContext: () => spriteContext };
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL("../lib/landing/particle-atlas.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  runInNewContext(code, { exports, document: { createElement() { creations++; return canvas; } } });
  const atlas = exports.particleAtlas();
  assert.equal(exports.particleAtlas(), atlas);
  assert.equal(creations, 1);
  assert.equal(rectangles, 24);
  assert.ok(canvas.width * canvas.height * 4 < 20_000);
  const draws = [];
  for (let lane = 0; lane < 4; lane++) {
    for (let variant = 0; variant < 3; variant++) {
      exports.paintParticle({ drawImage: (...args) => draws.push(args) }, atlas, lane, variant, 100, 50);
    }
  }
  assert.equal(draws.length, 12);
  for (const [, x, y, width, height] of draws) {
    assert.ok(x >= 0 && y >= 0 && x + width <= canvas.width && y + height <= canvas.height);
  }
  assert.equal(rectangles, 24, "painting must reuse the artwork without rebuilding it");
});
