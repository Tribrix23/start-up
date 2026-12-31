import type { Metadata } from "next";
import PublicOverview from "@/components/site/public-overview";
import styles from "@/components/site/public-overview.module.css";

export const metadata: Metadata = {
  title: "Command-line Tools — Pollybase",
  description: "Download the standalone Pollybase CLI for Windows, Linux, and macOS.",
  alternates: { canonical: "/developers/cli" },
};

const downloads = [
  { name: "Windows", architecture: "x86-64 · .exe", file: "pollybase-windows-amd64.exe" },
  { name: "Linux", architecture: "x86-64", file: "pollybase-linux-amd64" },
  { name: "macOS", architecture: "Apple silicon", file: "pollybase-macos-arm64" },
  { name: "macOS", architecture: "Intel", file: "pollybase-macos-amd64" },
] as const;

export default function CLIPage() {
  return <PublicOverview path="/developers/cli" category="Build" name="Command-line tools" title="Connect from your terminal." emphasis="Approve access in your browser."
    description="The standalone Pollybase CLI connects your terminal session to a workspace. Download a binary for your operating system without installing the Pollybase source or a language runtime."
    points={["Windows, Linux, and macOS binaries", "Browser approval for account sign-in", "A separate password for cluster access"]}
    sectionTitle="Your account, your approval."
    features={[
      { title: "Download your binary", text: "Choose your operating system and processor architecture. SHA-256 checksums are available alongside the downloads." },
      { title: "Approve the browser code", text: "The connect command opens Pollybase in your browser. Sign in, check the matching approval code, and approve the terminal session." },
      { title: "Connect your workspace", text: "Return to the terminal and supply the cluster password when prompted. The CLI holds its short-lived account token in memory." },
    ]}
    detailTitle="Keep approvals and credentials private."
    detail="Only approve a browser code for a terminal session you initiated. Your account sign-in and cluster password serve separate purposes. Approval requests expire, and the CLI requests token revocation when it exits normally."
    related={[
      { href: "/developers/sdk", title: "Building an application?", description: "Explore SDKs and integrations." },
      { href: "/product/connections", title: "Explore database connections", description: "Bring your existing providers to Pollybase." },
    ]}>
    <section className={styles.resources} aria-labelledby="cli-downloads-title"><h2 id="cli-downloads-title" className={styles.resourceTitle}>Download Pollybase CLI.</h2><div className={styles.downloads}>{downloads.map(item => <a key={item.file} href={`/downloads/${item.file}`} download><strong>{item.name}</strong><span>{item.architecture}</span></a>)}</div><a className={styles.checksum} href="/downloads/SHA256SUMS" download>Download SHA-256 checksums</a></section>
  </PublicOverview>;
}
