import assert from "node:assert/strict";
import test from "node:test";
import { animationBudget, lighterAnimationBudget } from "../lib/landing/animation-budget.ts";

test("high refresh and high DPI devices still have bounded rendering work", () => {
  const budget = animationBudget({ compact: false, cores: 16, memory: 16 });
  assert.ok(budget.particles <= 3200 && budget.particles > 1800 && budget.sparks <= 420);
  assert.equal(budget.fps, 60);
  assert.ok(budget.pixelRatio <= 1.5);
});
test("phones, low resource devices, and data saving receive lighter budgets", () => {
  for (const constraints of [{ compact: true }, { compact: false, cores: 4 }, { compact: false, memory: 4 }, { compact: false, saveData: true }]) {
    const budget = animationBudget(constraints);
    assert.ok(budget.particles <= 900 && budget.sparks <= 120);
    assert.ok(budget.fps <= 60 && budget.pixelRatio === 1);
  }
});
test("repeated slow frames can only reduce work and retain a visible effect", () => {
  let budget = animationBudget({ compact: false });
  for (let i = 0; i < 10; i++) {
    const next = lighterAnimationBudget(budget);
    assert.ok(next.particles <= budget.particles && next.sparks <= budget.sparks);
    assert.ok(next.fps <= budget.fps && next.pixelRatio <= budget.pixelRatio);
    assert.equal(next.fps, budget.fps, "reduce detail before sacrificing motion cadence");
    assert.ok(next.particles >= 240 && next.sparks >= 24);
    budget = next;
  }
});
