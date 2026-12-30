import type { MetadataRoute } from "next";
import { sections } from "@/lib/docs/sidebar";
import { siteOrigin } from "@/lib/site-metadata";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = new Set([
    "/",
    "/pricing",
    "/product/connections",
    "/product/pollydb",
    "/developers/cli",
    "/developers/sdk",
    "/docs",
  ]);

  for (const { items } of sections) {
    for (const { href } of items) {
      const path = href.split(/[?#]/, 1)[0];
      if (path.startsWith("/docs/")) paths.add(path);
    }
  }

  return Array.from(paths, path => ({ url: siteOrigin + path }));
}
