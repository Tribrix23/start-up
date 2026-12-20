import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { dashboardThemeInitializer } from "../lib/dashboard/theme-initializer.ts";

function initialize({ saved = null, dark = false, path = "/dashboard/demo/cluster", blocked = false } = {}) {
  const dataset = {};
  runInNewContext(dashboardThemeInitializer, {
    location: { pathname: path },
    localStorage: { getItem() { if (blocked) throw new Error("Storage blocked"); return saved; } },
    matchMedia: () => ({ matches: dark }),
    document: { documentElement: { dataset } },
  });
  return dataset.dashboardTheme;
}

test("saved dark mode is resolved before dashboard rendering", () => {
  assert.equal(initialize({ saved: "dark" }), "dark");
  assert.equal(initialize({ saved: "light", dark: true }), "light");
});

test("the launch screen resolves the dashboard theme before its first paint", () => {
  assert.equal(initialize({ saved: "dark", path: "/onboarding/launch" }), "dark");
  assert.equal(initialize({ saved: "light", dark: true, path: "/onboarding/launch" }), "light");
});
test("system theme follows the device including unavailable storage", () => {
  assert.equal(initialize({ saved: "system", dark: true }), "dark");
  assert.equal(initialize({ saved: "system", dark: false }), "light");
  assert.equal(initialize({ blocked: true, dark: true }), "dark");
  assert.equal(initialize({ saved: "unexpected", dark: true }), "dark");
});
test("dashboard appearance never changes public page first paint", () => {
  assert.equal(initialize({ saved: "dark", path: "/" }), undefined);
  assert.equal(initialize({ saved: "dark", path: "/authenticate/login" }), undefined);
  assert.equal(initialize({ saved: "dark", path: "/pricing" }), undefined);
});
