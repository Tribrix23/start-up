import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { animationBudget, lighterAnimationBudget } from "../lib/landing/animation-budget.ts";
import { paintParticle } from "../lib/landing/particle-atlas.ts";
import * as particleFlow from "../lib/landing/particle-flow.ts";

const compiled = ts.transpileModule(readFileSync(new URL("../components/landing/topology-transform.tsx", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText;

function sceneHarness() {
  const queued = new Map();
  const documentEvents = new Map();
  const reducedEvents = new Map();
  const effects = [];
  let intersection;
  let nextFrame = 0;
  let paints = 0;
  let particleDraws = 0;
  const leadingPositions = [];
  const scene = { clientWidth: 1100, clientHeight: 310, dataset: {}, style: { setProperty() {} } };
  const gradient = { addColorStop() {} };
  const context = new Proxy({}, { get: (_, name) => name === "createLinearGradient" || name === "createRadialGradient" ? () => gradient : () => {}, set: () => true });
  const canvas = { width: 0, height: 0, getContext: () => context };
  const refs = [{ current: scene }, { current: canvas }, { current: [] }];
  const reduced = { matches: false, addEventListener: (name, cb) => reducedEvents.set(name, cb), removeEventListener: name => reducedEvents.delete(name) };
  const document = { hidden: false, addEventListener: (name, cb) => documentEvents.set(name, cb), removeEventListener: name => documentEvents.delete(name) };
  const modules = {
    react: { useEffect: cb => effects.push(cb), useRef: () => refs.shift() },
    "react/jsx-runtime": { jsx: () => null, jsxs: () => null },
    "next/image": { default() {} },
    "@phosphor-icons/react": { Database() {} },
    "./topology-transform.module.css": { default: {} },
    "@/lib/landing/animation-budget": { animationBudget, lighterAnimationBudget },
    "@/lib/landing/particle-flow": particleFlow,
    "@/lib/landing/particle-atlas": { particleAtlas: () => ({}), paintParticle: (...args) => {
      if (particleDraws % 3200 === 0) leadingPositions.push([args[4], args[5]]);
      particleDraws++;
      paintParticle(...args);
    } },
    "@/lib/landing/reservoir": { waterColumns: 30, waterRows: 18, paintReservoir: () => paints++, paintReservoirGlow() {} },
  };
  const exports = {};
  runInNewContext(compiled, {
    exports,
    require(name) { assert.ok(name in modules, `Unexpected dependency: ${name}`); return modules[name]; },
    window: { innerWidth: 1262, devicePixelRatio: 2, matchMedia: query => query.includes("reduced-motion") ? reduced : { matches: false } },
    navigator: { maxTouchPoints: 0, hardwareConcurrency: 8, deviceMemory: 8 },
    document,
    performance: { now: () => 0 },
    getComputedStyle: () => ({ getPropertyValue: name => name === "--beam" ? "53%" : "86.5%" }),
    requestAnimationFrame: cb => { queued.set(++nextFrame, cb); return nextFrame; },
    cancelAnimationFrame: id => queued.delete(id),
    ResizeObserver: class { observe() {} disconnect() {} },
    IntersectionObserver: class { constructor(cb) { intersection = cb; } observe() {} disconnect() {} },
  });
  exports.default();
  const cleanup = effects[0]();
  return {
    queued, documentEvents, scene, canvas, cleanup,
    paints: () => paints,
    particleDraws: () => particleDraws,
    leadingPositions,
    visible(value) { intersection([{ isIntersecting: value }]); },
    hidden(value) { document.hidden = value; documentEvents.get("visibilitychange")(); },
    reduced(value) { reduced.matches = value; reducedEvents.get("change")(); },
    step(time) { const [id, cb] = queued.entries().next().value; queued.delete(id); cb(time); },
  };
}

test("the actual scene cancels work offscreen and in hidden tabs, then resumes", () => {
  const h = sceneHarness();
  assert.equal(h.queued.size, 0);
  h.visible(true); h.step(0);
  assert.equal(h.paints(), 1);
  assert.equal(h.queued.size, 1);
  h.visible(false);
  assert.equal(h.queued.size, 0);
  assert.equal(h.scene.dataset.animationState, "paused-offscreen");
  h.visible(true); h.hidden(true);
  assert.equal(h.queued.size, 0);
  assert.equal(h.scene.dataset.animationState, "paused-hidden");
  h.hidden(false); h.step(1000);
  assert.equal(h.paints(), 2);
  h.cleanup();
  assert.equal(h.queued.size, 0);
  assert.equal(h.documentEvents.size, 0);
});

test("the entire particle pool stays visible throughout the card cycle", () => {
  const h = sceneHarness();
  h.visible(true);
  for (const time of [0, 800, 1600, 2400, 3200, 4000]) {
    const before = h.particleDraws();
    h.step(time);
    assert.equal(h.particleDraws() - before, 3200, "each painted frame must use the full visible pool");
  }
  h.cleanup();
});

test("particles advance on consecutive display frames and avoid teleporting after a stall", () => {
  const h = sceneHarness();
  h.visible(true);
  for (const time of [0, 1000 / 60, 2000 / 60, 500]) h.step(time);
  const xs = h.leadingPositions.map(([x]) => x);
  assert.equal(xs.length, 4);
  assert.ok(xs.every(Number.isFinite));
  assert.ok(xs[1] > xs[0] && xs[2] > xs[1]);
  assert.ok(xs[3] > xs[2] && xs[3] - xs[2] < 20, "a late callback must not jump across the stream");
  h.cleanup();
});

test("delayed browser callbacks alone do not permanently strip particle density", () => {
  const h = sceneHarness();
  h.visible(true);
  for (let frame = 0; frame < 30; frame++) h.step(frame * 80);
  assert.equal(h.scene.dataset.particleBudget, "3200");
  assert.equal(h.scene.dataset.sparkBudget, "420");
  h.cleanup();
});

test("desktop paints every 60Hz frame, bounds the backing canvas, and renders reduced motion only once", () => {
  const h = sceneHarness();
  h.visible(true);
  for (let i = 0; i < 10; i++) h.step(i * 1000 / 60);
  assert.equal(h.paints(), 10);
  assert.equal(h.canvas.width, 1650);
  assert.equal(h.scene.dataset.particleBudget, "3200");
  h.reduced(true); h.step(1000);
  assert.equal(h.queued.size, 0);
  assert.equal(h.scene.dataset.animationState, "static");
  h.cleanup();
});
