import test from "node:test";
import assert from "node:assert/strict";
import { dashboardFetch, retryDelay } from "../lib/dashboard/dashboard-fetch.ts";

const read = "/api/clusters/12345678-1234-1234-1234-123456789abc/databases";
test("a dropped connection and a 503 recover on the third read", async t => {
  let calls = 0;
  t.mock.method(globalThis,"fetch", async () => {
    if (++calls === 1) throw new TypeError("network");
    return new Response("ok", {status:calls===2?503:200});
  });
  assert.equal((await dashboardFetch(read)).status,200);
  assert.equal(calls,3);
});

test("never replay writes, auth, SQL, provider tests, redirects or other origins",async t=>{
  const stub=t.mock.method(globalThis,"fetch",async()=>new Response(null,{status:502}));
  for (const method of ["POST","PATCH","PUT","DELETE"]) await dashboardFetch(read,{method});
  for (const path of ["/api/auth/session",read+"?action=test",read+"/test",read+"/explore","https://example.org/api/clusters",read+"/../gateway"]) {
    await dashboardFetch(path);
  }
  assert.equal(stub.mock.callCount(),10);
});

test("don't retry permission, validation or rate-limit failures",async t=>{
  for (const status of [401,403,404,409,422,429,500]) {
    const stub=t.mock.method(globalThis,"fetch",async()=>new Response(null,{status}));
    assert.equal((await dashboardFetch(read)).status,status);
    assert.equal(stub.mock.callCount(),1);
    stub.mock.restore();
  }
});

test("cancellation during backoff stops all retries", async t=>{
  const c=new AbortController();
  const stub=t.mock.method(globalThis,"fetch",async()=>new Response(null,{status:504}));
  const pending=dashboardFetch(read,{signal:c.signal});
  setTimeout(()=>c.abort(),10);
  await assert.rejects(pending,{name:"AbortError"});
  assert.equal(stub.mock.callCount(),1);
});

test("honor server delays without waiting indefinitely",()=>{
  assert.equal(retryDelay(new Response(null,{headers:{"Retry-After":"4"}}),1),4000);
  assert.equal(retryDelay(new Response(null,{headers:{"Retry-After":"60"}}),1),null);
});
