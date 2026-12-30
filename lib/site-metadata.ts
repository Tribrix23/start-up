export const siteOrigin = "https://pollybase.com";
export const siteName = "Pollybase";
export const siteDescription =
  "Connect PostgreSQL and MongoDB or start with PollyDB. Route queries, split data across shards, and monitor database health from one workspace.";

const homepage = `${siteOrigin}/`;
const organizationId = `${homepage}#organization`;

export const homepageStructuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": organizationId,
      name: siteName,
      url: homepage,
      logo: `${siteOrigin}/pollybase-symbol-transparent.png`,
      email: "official@pollybase.com",
      description: "Pollybase helps developers manage and scale databases across cloud providers.",
    },
    {
      "@type": "WebSite",
      "@id": `${homepage}#website`,
      name: siteName,
      url: homepage,
      description: siteDescription,
      inLanguage: "en",
      publisher: { "@id": organizationId },
    },
  ],
};
