import type { MetadataRoute } from "next";
import { sections } from "@/lib/docs/sidebar";
import { siteOrigin } from "@/lib/site-metadata";

// Record substantive edits here, including shared changes to links or structured data.
// Keep these dates independent of build time, filesystem mtimes and deployment tags.
const edits: Record<string, string> = {
  "/": "2027-01-02", // Homepage introduction and brand icons
  "/pricing": "2026-12-30", // Canonical URL
  "/docs": "2026-12-31",
  "/product/pollydb": "2026-12-31",
  "/product/connections": "2026-12-31",
  "/developers/cli": "2026-12-31",
  "/developers/sdk": "2026-12-31",
};
const guideTemplateUpdated = "2026-12-31"; // Related guides, breadcrumbs and TechArticle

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

  return Array.from(paths, path => ({
    url: siteOrigin + path,
    lastModified: edits[path] ?? (path.startsWith("/docs/") ? guideTemplateUpdated : undefined),
  }));
}
