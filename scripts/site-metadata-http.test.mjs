import assert from "node:assert/strict";
import test from "node:test";

test("public pages identify Pollybase and canonicalize to their sitemap URLs", {
  skip: !process.env.TEST_APP_URL,
}, async () => {
  const base = new URL(process.env.TEST_APP_URL);
  assert.ok(["localhost", "127.0.0.1"].includes(base.hostname));
  const home = "https://pollybase.com/";

  async function get(path) {
    const response = await fetch(base.origin + path, { redirect: "error" });
    assert.equal(response.status, 200, path);
    return response.text();
  }

  const sitemap = await get("/sitemap.xml");
  const urls = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), match => match[1]);
  assert.ok(urls.includes(home));
  assert.ok(urls.includes(home + "docs/getting-started"));

  for (const url of urls) {
    assert.ok(url.startsWith(home), url);
    const html = await get(new URL(url).pathname + "?utm_source=test");
    const canonicals = Array.from(html.matchAll(/<link rel="canonical" href="([^"]+)"/g),
      match => new URL(match[1]).href);
    assert.deepEqual(canonicals, [url], url);

    const scripts = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)];
    if (url !== home) {
      assert.equal(scripts.length, 0, url);
      continue;
    }
    assert.equal(scripts.length, 1);
    const data = JSON.parse(scripts[0][1]);
    assert.equal(data["@context"], "https://schema.org");
    const org = data["@graph"].find(item => item["@type"] === "Organization");
    const site = data["@graph"].find(item => item["@type"] === "WebSite");
    for (const item of [org, site]) {
      assert.equal(item.name, "Pollybase");
      assert.equal(item.url, home);
    }
    assert.ok(org["@id"]);
    assert.equal(site.publisher["@id"], org["@id"]);
    assert.equal(org.logo, home + "pollybase-symbol-transparent.png");
  }

  const login = await get("/authenticate/login");
  assert.doesNotMatch(login, /rel="canonical"|type="application\/ld\+json"/);
});
