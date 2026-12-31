import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export function publicUrl(value, origin) {
  const url = new URL(value, origin);
  if (url.origin !== origin || url.username || url.password || url.search || url.hash ||
      !/^(\/$|\/pricing$|\/product\/|\/developers\/|\/docs(?:\/|$))/.test(url.pathname) ||
      /%|\\/.test(url.pathname)) {
    throw Error("Only canonical public Pollybase pages can be submitted.");
  }
  return url.href;
}

export function sitemapUrls(xml, origin) {
  if (!/<urlset\b/.test(xml)) throw Error("Expected a sitemap URL set.");
  const urls = [...new Set([...xml.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/g)]
    .map(match => publicUrl(match[1].trim(), origin)))];
  if (!urls.length || urls.length > 10000) throw Error("Expected 1–10,000 public URLs.");
  return urls;
}

async function get(url) {
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(25000),
    headers: { "User-Agent": "Pollybase-IndexNow" } });
  if (!response.ok) throw Error("Public file unavailable. HTTP " + response.status);
  return response.text();
}

export async function main(args) {
  const { origin, key } = JSON.parse(await readFile(new URL("./indexnow.json", import.meta.url), "utf8"));
  if (origin !== "https://pollybase.com" || !/^[a-f0-9]{32}$/.test(key)) throw Error("Invalid IndexNow configuration.");
  const dry = args.includes("--dry-run");
  const inputs = args.filter(arg => arg !== "--dry-run");
  if (inputs.some(arg => arg.startsWith("-"))) throw Error("Use npm run indexnow -- [--dry-run] [/public-path ...]");
  const urlList = inputs.length
    ? [...new Set(inputs.map(path => publicUrl(path, origin)))]
    : sitemapUrls(await get(origin + "/sitemap.xml"), origin);
  if (!urlList.length || urlList.length > 10000) throw Error("Too many URLs.");
  const keyLocation = origin + "/" + key + ".txt";
  if (dry) {
    console.log(JSON.stringify({ host: new URL(origin).host, keyLocation, urlList }, null, 2));
    return;
  }
  if ((await get(keyLocation)).trim() !== key) throw Error("Deploy the matching public key file before submitting.");
  const response = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(30000),
    headers: { "Content-Type": "application/json; charset=utf-8", "User-Agent": "Pollybase-IndexNow" },
    body: JSON.stringify({ host: new URL(origin).host, key, keyLocation, urlList }),
  });
  if (![200, 202].includes(response.status)) throw Error("IndexNow rejected the request. HTTP " + response.status);
  console.log("IndexNow received " + urlList.length + " URLs. HTTP " + response.status +
    (response.status === 202 ? " (key validation pending)." : ".") + " Indexing is not guaranteed.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
}
