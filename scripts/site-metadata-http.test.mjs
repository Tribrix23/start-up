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
  const all = new Set(urls);
  assert.equal(all.size, urls.length);
  const dates = [...sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map(match => match[1]);
  assert.equal(dates.length, urls.length);
  for (const value of dates) {
    assert.match(value, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(new Date(value).toISOString().slice(0, 10), value);
  }
  assert.ok(urls.includes(home + "docs/resources/postgres-pagination"));
  assert.ok(urls.includes(home));
  assert.ok(urls.includes(home + "docs/getting-started"));

  for (const url of urls) {
    assert.ok(url.startsWith(home), url);
    const html = await get(new URL(url).pathname + "?utm_source=test");
    const canonicals = Array.from(html.matchAll(/<link rel="canonical" href="([^"]+)"/g),
      match => new URL(match[1]).href);
    assert.deepEqual(canonicals, [url], url);

    const scripts = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)];
    const guide = url.startsWith(home + "docs/");
    if (guide || url.startsWith(home + "product/") || url.startsWith(home + "developers/")) {
      assert.equal(scripts.length, 1, url);
      assert.match(scripts[0][0], /nonce="[^"]+"/, url);
      assert.match(html, /<nav [^>]*aria-label="Breadcrumb"/, url);
      const data = JSON.parse(scripts[0][1]);
      assert.equal(data["@context"], "https://schema.org");
      const trail = data["@graph"].find(item => item["@type"] === "BreadcrumbList").itemListElement;
      assert.deepEqual(trail.map(item => item.item), guide ? [home, home + "docs", url] : [home, url], url);
      trail.forEach((item, index) => assert.equal(item.position, index + 1));
      if (guide) {
        const article = data["@graph"].find(item => item["@type"] === "TechArticle");
        assert.equal(article.mainEntityOfPage, url);
        assert.equal(article.headline, trail.at(-1).name);
        assert.ok(article.description && article.articleSection);
        const related = html.match(/<nav [^>]*aria-label="Related guides"[^>]*>(.*?)<\/nav>/s);
        assert.ok(related, url);
        const targets = [...related[1].matchAll(/href="([^"]+)"/g)].map(m => new URL(m[1], home).href);
        assert.equal(new Set(targets).size, 2, url);
        for (const target of targets) assert.ok(target !== url && all.has(target), url + " -> " + target);
      }
      continue;
    }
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

  const example = await get("/examples/postgres-pagination.sql");
  assert.match(example, /CREATE TEMP TABLE packing_queue/);
  assert.match(example, /ROLLBACK;\s*$/);
  const login = await get("/authenticate/login");
  assert.doesNotMatch(login, /rel="canonical"|type="application\/ld\+json"/);
});

test("homepage and pricing advertise accessible Pollybase icons", {
  skip: !process.env.TEST_APP_URL,
}, async () => {
  const base = new URL(process.env.TEST_APP_URL);
  assert.ok(["localhost", "127.0.0.1"].includes(base.hostname));
  const icons = new Map([
    ["/favicon.ico", 0], ["/icon.png", 32], ["/favicon-48.png", 48],
    ["/favicon-96.png", 96], ["/apple-touch-icon.png", 180],
  ]);
  for (const path of ["/", "/pricing"]) {
    const response = await fetch(new URL(path, base), { redirect: "error" });
    assert.equal(response.status, 200);
    const links = (await response.text()).match(/<link [^>]*>/g) ?? [];
    for (const [url, size] of icons) {
      const rel = size === 180 ? "apple-touch-icon" : "icon";
      assert.ok(links.some(tag => tag.includes(`rel="${rel}"`) && tag.includes(`href="${url}"`)), url);
    }
  }
  for (const [url, size] of icons) {
    const response = await fetch(new URL(url, base), { redirect: "error" });
    assert.equal(response.status, 200, url);
    assert.match(response.headers.get("content-type") ?? "", /^image\//);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (size) {
      assert.equal(bytes.readUInt32BE(16), size, url);
      assert.equal(bytes.readUInt32BE(20), size, url);
    } else {
      assert.equal(bytes.readUInt16LE(2), 1);
      const sizes = Array.from({ length: bytes.readUInt16LE(4) }, (_, i) => bytes[6 + 16 * i] || 256);
      assert.deepEqual(sizes, [16, 32, 48, 96, 256]);
    }
  }
});
