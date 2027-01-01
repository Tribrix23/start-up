import type { Metadata } from "next";
import localFont from "next/font/local";
import SiteShell from "@/components/site/site-shell";
import { connection } from "next/server";
import { headers } from "next/headers";
import { dashboardThemeInitializer } from "@/lib/dashboard/theme-initializer";
import { currentUser } from "@/lib/auth/current-user";
import { userDestination } from "@/lib/auth/sessions";
import { siteDescription, siteOrigin } from "@/lib/site-metadata";
import "./globals.css";

const geistSans = localFont({
  src: "../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  variable: "--font-geist-sans",
  display: "swap",
});

const geistMono = localFont({
  src: "../node_modules/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2",
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: "Pollybase — Manage and Scale Databases Across Providers",
  icons: {
    icon: [
      { url: "/favicon.ico", type: "image/x-icon", sizes: "16x16 32x32 48x48 96x96 256x256" },
      { url: "/icon.png", type: "image/png", sizes: "32x32" },
      { url: "/favicon-48.png", type: "image/png", sizes: "48x48" },
      { url: "/favicon-96.png", type: "image/png", sizes: "96x96" },
    ],
    apple: { url: "/apple-touch-icon.png", type: "image/png", sizes: "180x180" },
  },
  description: siteDescription,
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  await connection();
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const user = await currentUser();
  const siteUser = user ? { fullName: `${user.firstName} ${user.lastName}`.trim(), destination: userDestination(user) } : null;
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head><script nonce={nonce} dangerouslySetInnerHTML={{ __html: dashboardThemeInitializer }} /></head>
      <body className="min-h-full flex flex-col"><SiteShell user={siteUser}>{children}</SiteShell></body>
    </html>
  );
}
