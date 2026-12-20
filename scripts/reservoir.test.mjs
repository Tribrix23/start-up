import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as reservoir from '../lib/landing/reservoir.ts';
import { animationBudget, lighterAnimationBudget } from '../lib/landing/animation-budget.ts';
import { FramePacer } from '../lib/landing/particle-flow.ts';

function canvasContext() {
  let gradients = 0;
  const gradient = { addColorStop() {} };
  const context = new Proxy({}, {
    get(_, name) { return (...args) => {
      for (const value of args) if (typeof value === 'number') assert.ok(Number.isFinite(value), `${String(name)} received ${value}`);
      if (name === 'createLinearGradient' || name === 'createRadialGradient') { gradients++; return gradient; }
    }; }, set() { return true; },
  });
  return { context, gradients: () => gradients };
}
const tank = { x: 850, top: 80, bottom: 240, radius: 89, rim: 20 };
test('reservoir rejects invalid geometry before calling canvas APIs', () => {
  const c = canvasContext();
  for (const key of Object.keys(tank)) for (const value of [NaN, Infinity, -Infinity]) {
    const invalid = { ...tank, [key]: value };
    reservoir.paintReservoir(c.context, invalid, 150, () => 0);
    reservoir.paintReservoirGlow(c.context, invalid, 1, 0);
  }
  for (const level of [NaN, Infinity, -Infinity]) reservoir.paintReservoir(c.context, tank, level, () => 0);
  reservoir.paintReservoir(c.context, { ...tank, radius: 0 }, 150, () => 0);
  assert.equal(c.gradients(), 0);
  reservoir.paintReservoir(c.context, tank, 150, () => 0);
  reservoir.paintReservoirGlow(c.context, tank, 1, 0);
  assert.ok(c.gradients() > 0);
});

const compiled = ts.transpileModule(readFileSync(new URL('../components/landing/topology-transform.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
function sceneHarness(cssValue) {
  const c = canvasContext();
  const frames = new Map(); const effects = []; let nextFrame = 0; let resize; let intersection;
  const scene = { clientWidth: 1100, clientHeight: 310, dataset: {}, style: { setProperty() {} } };
  const surface = { width: 0, height: 0, getContext: () => c.context };
  const refs = [{ current: scene }, { current: surface }, { current: Array.from({ length: 3 }, () => ({ offsetWidth: 220, style: {} })) }];
  const media = { matches: false, addEventListener() {}, removeEventListener() {} };
  const modules = {
    react: { useEffect: f => effects.push(f), useRef: () => refs.shift() },
    'react/jsx-runtime': { jsx() {}, jsxs() {} }, 'next/image': { default() {} }, '@phosphor-icons/react': { Database() {} }, './topology-transform.module.css': { default: {} },
    '@/lib/landing/reservoir': reservoir, '@/lib/landing/animation-budget': { animationBudget, lighterAnimationBudget }, '@/lib/landing/particle-flow': { FramePacer },
  };
  const exports = {};
  runInNewContext(compiled, {
    exports, require(name) { assert.ok(name in modules, name); return modules[name]; },
    window: { innerWidth: 1200, devicePixelRatio: 1, matchMedia: () => media }, navigator: { maxTouchPoints: 0, hardwareConcurrency: 8, deviceMemory: 8 },
    document: { hidden: false, createElement: () => ({ getContext: () => c.context }), addEventListener() {}, removeEventListener() {} },
    performance: { now: () => 0 }, getComputedStyle: () => ({ getPropertyValue: cssValue }),
    requestAnimationFrame: f => { frames.set(++nextFrame, f); return nextFrame; }, cancelAnimationFrame: id => frames.delete(id),
    ResizeObserver: class { constructor(f) { resize = f; } observe() {} disconnect() {} },
    IntersectionObserver: class { constructor(f) { intersection = f; } observe() {} disconnect() {} },
  });
  exports.default(); const cleanup = effects[0]();
  return { scene, frames, cleanup, gradients: c.gradients, resize: () => resize(), show: () => intersection([{ isIntersecting: true }]), step: time => { const [id, f] = frames.entries().next().value; frames.delete(id); f(time); } };
}
test('missing and invalid transition styles still produce finite canvas coordinates', () => {
  for (const value of ['', 'NaN', 'Infinity', '-10%', '999%']) {
    const h = sceneHarness(() => value);
    h.show(); const before = h.gradients(); h.step(0); h.step(20);
    assert.ok(h.gradients() > before);
    h.cleanup(); assert.equal(h.frames.size, 0);
  }
});
test('collapsed scenes pause, recover after resize, and ignore late observer callbacks after cleanup', () => {
  const h = sceneHarness(name => name === '--beam' ? '53%' : '86.5%');
  h.scene.clientWidth = 0; h.resize(); h.show(); assert.equal(h.frames.size, 0);
  h.scene.clientWidth = 1100; h.resize(); assert.equal(h.frames.size, 1); h.step(0);
  const before = h.gradients(); h.cleanup(); h.resize(); h.show();
  assert.equal(h.frames.size, 0); assert.equal(h.gradients(), before);
});
