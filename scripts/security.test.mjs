import assert from "node:assert/strict";
import test from "node:test";
import { isCrossOriginWrite, securityHeaders } from "../lib/security/headers.ts";
import { clusterPath, isValidUserId, validateClusterDraft } from "../lib/dashboard/cluster-config.ts";

test("dashboard identifiers reject markup, traversal, and encoded separators", () => {
  for (const value of ["1232", "demo-user", "user_123", "e8d87db1-40db-4b5f-9e6d-289ec12b195d"]) assert.equal(isValidUserId(value), true);
  for (const value of ["", "../admin", "a/b", "<svg onload=alert(1)>", "%2fadmin", "a".repeat(65)]) assert.equal(isValidUserId(value), false);
  assert.equal(clusterPath("1232"), "/dashboard/1232/cluster");
  assert.equal(clusterPath("a/b"), "/dashboard/a%2Fb/cluster");
});

const draft = { name: "Production cluster", plan: "Developer", topology: "Custom", audience: "Personal", useCase: "", provider: "" };
test("cluster validation rejects markup, overlong inputs, and unexpected select values", () => {
  assert.equal(validateClusterDraft(draft), null);
  for (const name of ["<img src=x onerror=alert(1)>", "<script>alert(1)</script>", "a".repeat(64), "a", ""]) assert.ok(validateClusterDraft({ ...draft, name }));
  for (const field of ["plan", "topology", "audience", "useCase", "provider"]) assert.ok(validateClusterDraft({ ...draft, [field]: "__proto__" }));
});

test("production CSP and headers block inline script handlers, embedding, and MIME sniffing", () => {
  const headers = securityHeaders("test-nonce", false);
  const csp = headers["Content-Security-Policy"];
  assert.ok(csp.includes("'nonce-test-nonce'"));
  assert.ok(csp.includes("'strict-dynamic'"));
  assert.ok(csp.includes("script-src-attr 'none'"));
  assert.ok(csp.includes("frame-src 'none'"));
  assert.ok(csp.includes("frame-ancestors 'none'"));
  assert.ok(csp.includes("form-action 'self'"));
  assert.ok(!csp.includes("unsafe-eval"));
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
  assert.equal(headers["X-Frame-Options"], "DENY");
});

test("cross-origin writes and missing origins are rejected while same-origin writes pass", () => {
  const url = "https://example.com/dashboard/1232/cluster/new";
  const request = (method, headers = {}) => new Request(url, { method, headers });
  assert.equal(isCrossOriginWrite(request("POST", { origin: "https://example.com" })), false);
  assert.equal(isCrossOriginWrite(request("POST", { origin: "https://attacker.example" })), true);
  assert.equal(isCrossOriginWrite(request("DELETE")), true);
  assert.equal(isCrossOriginWrite(request("POST", { origin: "https://example.com", "sec-fetch-site": "cross-site" })), true);
  assert.equal(isCrossOriginWrite(request("GET")), false);
});
