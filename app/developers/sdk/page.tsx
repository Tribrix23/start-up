import type { Metadata } from "next";
import PublicOverview from "@/components/site/public-overview";
import styles from "@/components/site/public-overview.module.css";

export const metadata: Metadata = {
  title: "SDKs & Integrations — Pollybase",
  description: "Server-side SDKs and web, mobile, and backend integration examples for Pollybase.",
  alternates: { canonical: "/developers/sdk" },
};

const example = `import { createClient } from '@pollybase/sdk';

const db = createClient(
  process.env.POLLYBASE_URL,
  process.env.POLLYBASE_API_KEY,
);

const databases = await db.databases();
const tables = await db.tables();`;

export default function SDKPage() {
  return <PublicOverview path="/developers/sdk" category="Build" name="SDKs & integrations" title="Build with Pollybase." emphasis="Keep cluster keys on your server."
    description="Use the JavaScript and TypeScript client for your cluster gateway, with integration packages and examples for web applications, mobile clients, and backend services."
    points={["JavaScript and TypeScript server client", "Web and mobile integration examples", "Scoped keys for gateway reads and writes"]}
    sectionTitle="A boundary between your users and your cluster."
    features={[
      { title: "Server-side data access", text: "Discover connected databases and tables, read supported SQL queries, and work with PollyDB records through the core SDK." },
      { title: "Framework integrations", text: "Integration packages and examples cover React, Next.js, Vue, Vite, SvelteKit, Expo, Kotlin, Flutter, Swift, and Django." },
      { title: "Application-owned authorization", text: "Your server verifies user sessions and authorizes data access. Browser and mobile clients call your application’s routes with user sessions." },
    ]}
    detailTitle="Package availability."
    detail="The SDKs are currently distributed as local source packages or versioned private archives. They are not currently available through a public npm installation. Use the matching core and framework packages from your Pollybase distribution."
    related={[
      { href: "/developers/cli", title: "Prefer the terminal?", description: "Explore the standalone Pollybase CLI." },
      { href: "/product/pollydb", title: "Explore PollyDB", description: "Built-in storage for records and tables." },
    ]}>
    <section className={styles.resources} aria-labelledby="sdk-example-title"><h2 id="sdk-example-title" className={styles.resourceTitle}>A small server-side starting point.</h2><pre className={styles.code}><code>{example}</code></pre><p className={styles.resourceNote}>Set the cluster endpoint and a scoped API key in your server environment. Discovery requires gateway:read permission.</p></section>
  </PublicOverview>;
}
