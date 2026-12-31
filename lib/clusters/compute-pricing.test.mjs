import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {computeRates, computeQuote, estimateHours, formatComputePrice} from "./compute-pricing.ts";

test("monthly subscriptions include Starter Edge without an add-on", () => {
  for (const [plan, cents] of [["Developer",0],["Pro",2200],["Business Basic",4900],["Business Pro",20000]]) {
    assert.equal(computeQuote(plan,"starter_edge",[]).total, cents);
  }
  assert.equal(formatComputePrice(computeRates.starter_edge), "Included");
  assert.equal(formatComputePrice(computeRates.custom), "Request a quote");
  assert.equal(computeQuote("Enterprise","enterprise_scale",[]), null);
  assert.equal(computeQuote("Pro","unknown",[]), null);
  assert.equal(computeQuote("Pro","shared_micro",["custom"]), null);
});

test("pooled monthly pricing and distinct annual subscription estimates", () => {
  assert.equal(formatComputePrice(computeRates.shared_micro), "$9.00 / month");
  assert.equal(computeQuote("Pro","shared_micro",[]).total,2600);
  assert.equal(computeQuote("Pro","shared_small",[]).total,3600);
  assert.equal(computeQuote("Pro","shared_medium",[]).total,5600);
  assert.equal(computeQuote("Pro","shared_micro",[],"annual").total,2400);
  assert.equal(computeQuote("Business Basic","shared_medium",[]).total,7600);
  assert.equal(computeQuote("Business Pro","dedicated_plus",[]).total,54420);
});

test("one account credit can only reduce compute", () => {
  assert.deepEqual(computeQuote("Pro","shared_micro",["shared_small","shared_micro"]),
    {subscription:2200,compute:3700,credit:500,total:5400});
  assert.equal(computeQuote("Business Pro","shared_medium",[]).credit,3900);
  assert.equal(computeQuote("Business Pro","shared_medium",[]).total,20000);
});

test("dedicated prices and documentation match all cards", () => {
  assert.equal(estimateHours,730);
  assert.equal(computeRates.enterprise_scale.monthlyCents,155490);
  const doc = readFileSync(new URL("../../docs/proposed-compute-pricing.md",import.meta.url),"utf8");
  for (const [id,rate] of Object.entries(computeRates)) {
    assert.equal(rate.id,id);
    const amount = rate.monthlyCents == null ? "Quote" : (rate.monthlyCents/100).toFixed(2);
    assert.ok(doc.includes("| "+rate.name+" | "+amount+" |"),id);
  }
});
