import test from "node:test";
import assert from "node:assert/strict";
import { publicUrl, sitemapUrls, main } from "./indexnow.mjs";

const origin = "https://pollybase.com";
test("submit only public canonical URLs, deduplicating sitemap entries", () => {
  const xml = '<urlset><url><loc>https://pollybase.com/docs</loc></url><url><loc>https://pollybase.com/docs</loc></url></urlset>';
  assert.deepEqual(sitemapUrls(xml, origin), [origin + "/docs"]);
  for (const path of ["/", "/docs", "/docs/core-concepts/pollydb", "/pricing", "/product/pollydb"]) {
    assert.equal(publicUrl(path, origin), origin + path);
  }
  for (const path of ["/dashboard/account", "/api/health", "/authenticate/login", "/docs?secret=x",
    "/docs#intro", "https://example.com/docs", "https://user@pollybase.com/docs", "/docs/%2Fsecret"]) {
    assert.throws(() => publicUrl(path, origin));
  }
  assert.throws(() => sitemapUrls("<urlset/>", origin));
  assert.throws(() => sitemapUrls("<html>unavailable</html>", origin));
});

test("verify key before posting and distinguish accepted requests from failures", async t => {
  const { readFile } = await import("node:fs/promises");
  const { key } = JSON.parse(await readFile(new URL("./indexnow.json", import.meta.url), "utf8"));
  let requests = 0, status = 200, wrongKey = false;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.endsWith(".txt")) return new Response(wrongKey ? "wrong" : key);
    requests++;
    assert.equal(url, "https://api.indexnow.org/indexnow");
    assert.deepEqual(JSON.parse(options.body).urlList, [origin + "/docs"]);
    return new Response(null, { status });
  });
  for (status of [200, 202]) await main(["/docs"]);
  status = 429;
  await assert.rejects(main(["/docs"]), /429/);
  wrongKey = true;
  await assert.rejects(main(["/docs"]), /matching public key/);
  assert.equal(requests, 3);
});
