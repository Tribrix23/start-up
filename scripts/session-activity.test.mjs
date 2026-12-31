import assert from "node:assert/strict";
import test from "node:test";
import { watchSession } from "../lib/auth/session-activity.ts";
import { dashboardFetch } from "../lib/dashboard/dashboard-fetch.ts";

const settle = () => new Promise(resolve => setImmediate(resolve));

function browser(t) {
  const doc = new EventTarget();
  const win = new EventTarget();
  const redirects = [], timers = new Map(), requests = [];
  let sequence = 0;
  const state = { status: 204 };
  doc.hidden = false;
  win.location = {
    pathname: "/dashboard/test/account",
    replace: path => redirects.push(path),
    reload: () => assert.fail("protected page should leave the dashboard"),
  };
  win.setTimeout = (callback, delay) => {
    timers.set(++sequence, { callback, delay });
    return sequence;
  };
  win.clearTimeout = id => timers.delete(id);
  globalThis.window = win;
  globalThis.document = doc;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url !== "/api/auth/activity") return new Response(null, { status: 401 });
    requests.push(options);
    if (state.status === 0) throw new TypeError("offline");
    return new Response(null, { status: state.status });
  });
  const stop = watchSession(true);
  t.after(() => { stop(); delete globalThis.window; delete globalThis.document; });
  return { win, doc, state, requests, redirects, timers, stop };
}

test("a visible phone detects revocation without input and never renews on a poll", async t => {
  const { state, requests, redirects, timers } = browser(t);
  await settle();
  assert.equal(timers.size, 1);
  const [next] = timers.values();
  assert.equal(next.delay, 10000);
  state.status = 401;
  next.callback();
  await settle();
  assert.deepEqual(requests.map(r => r.method), ["GET", "GET"]);
  assert.deepEqual(redirects, ["/authenticate/login?next=%2Fdashboard%2Ftest%2Faccount"]);
  assert.equal(timers.size, 0);
});

test("resume checks immediately, coalesces events and handles a restored page", async t => {
  const { win, doc, state, requests, redirects, timers } = browser(t);
  await settle();
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  win.dispatchEvent(new Event("focus"));
  assert.equal(timers.size, 0);
  assert.equal(requests.length, 1);
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  win.dispatchEvent(new Event("focus"));
  await settle();
  assert.equal(requests.length, 2);
  win.dispatchEvent(new Event("pagehide"));
  assert.equal(timers.size, 0);
  state.status = 401;
  win.dispatchEvent(new Event("pageshow"));
  await settle();
  assert.equal(redirects.length, 1);
});

test("network and provider errors cannot sign out a valid user", async t => {
  const { win, requests, state, redirects } = browser(t);
  await settle();
  await dashboardFetch("/api/clusters");
  await settle();
  assert.equal(requests.length, 2);
  state.status = 0;
  win.dispatchEvent(new Event("focus"));
  await settle();
  state.status = 503;
  win.dispatchEvent(new Event("online"));
  await settle();
  assert.equal(redirects.length, 0);
  state.status = 401;
  await dashboardFetch("/api/account");
  await settle();
  assert.equal(redirects.length, 1);
});

test("cleanup ignores an in-flight check and stops future activity", async t => {
  const { stop, state, requests, win, redirects, timers } = browser(t);
  await settle();
  state.status = 401;
  win.dispatchEvent(new Event("online"));
  stop();
  await settle();
  win.dispatchEvent(new Event("focus"));
  assert.equal(requests.length, 2);
  assert.equal(timers.size, 0);
  assert.equal(redirects.length, 0);
});
