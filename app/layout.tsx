import type { Metadata } from "next";
import localFont from "next/font/local";
import SiteShell from "@/components/site/site-shell";
import { connection } from "next/server";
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
  title: "Pollybase — Distributed Database Control Plane",
  icons: {
    icon: { url: "/icon.png?v=4", type: "image/png", sizes: "32x32" },
    apple: "/icon.png",
  },
  description:
    "Unify your databases. Scale without lock-in. Connect PostgreSQL, MySQL, MongoDB, and analytical engines through one distributed database control plane.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  await connection();
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col"><SiteShell>{children}</SiteShell></body>
    </html>
  );
}
