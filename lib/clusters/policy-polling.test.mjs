import assert from "node:assert/strict";
import test from "node:test";
import {policyDelay, policyInterval, watchPolicies, refreshPolicies} from "./policy-polling.ts";

test("subscription cadence bounds and active phases", () => {
  for (const [plan, active, idle] of [
    ["Developer",10,60], ["Pro",5,60], ["Business Basic",3,45], ["Business Pro",2,30], ["Enterprise",2,30], ["unknown",10,60]
  ]) {
    assert.equal(policyDelay(plan,true,0),active*1000);
    assert.equal(policyDelay(plan,false,0),idle*1000);
    assert.equal(policyDelay(plan,true,1),active*1150);
    assert.ok(policyInterval({limits:{plan},jobs:[{state:"copying"}]}) <= active*1150);
    assert.ok(policyInterval({tableAllowance:{plan},collections:[{movingBuckets:3}]}) <= active*1150);
    assert.ok(policyInterval({limits:{plan},jobs:[{state:"incremental"}]}) >= idle*1000);
  }
});

test("shared, visible only, invalidation beats an old request, last observer releases", async (t) => {
  const events = new EventTarget();
  const requests = [], results = [];
  for (const [key, value] of Object.entries({
    window:events,document:events,navigator:{onLine:true},
    fetch:(_url, init) => new Promise(resolve => requests.push({signal:init.signal,resolve}))
  })) {
    const original=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value, configurable:true});
    t.after(()=>original?Object.defineProperty(globalThis,key,original):delete globalThis[key]);
  }
  const path="/api/clusters/test/sharding";
  const first=watchPolicies(path,()=>results.push("first"),assert.fail);
  const second=watchPolicies(path,x=>results.push(x.id),assert.fail);
  t.after(first); t.after(second);
  assert.equal(requests.length,1);
  const updated=refreshPolicies(path);
  assert.ok(requests[0].signal.aborted);
  requests[1].resolve(Response.json({id:"latest"}));
  requests[0].resolve(Response.json({id:"old"}));
  await updated;
  assert.deepEqual(results,["first","latest"]);
  first();
  events.hidden=true;
  events.dispatchEvent(new Event("visibilitychange"));
  events.dispatchEvent(new Event("focus"));
  assert.equal(requests.length,2);
  events.hidden=false;
  events.dispatchEvent(new Event("visibilitychange"));
  events.dispatchEvent(new Event("focus"));
  assert.equal(requests.length,3);
  second();
  assert.ok(requests[2].signal.aborted);
  events.dispatchEvent(new Event("focus"));
  assert.equal(requests.length,3);
});
