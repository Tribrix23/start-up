import type { NextConfig } from "next";
import authMapAsset from "./lib/auth/network-map-asset.json";

const nextConfig: NextConfig = {
  ...(process.env.POLLYBASE_CONTAINER === '1' ? {output:'standalone' as const} : {}),
  experimental: {
    agentFeedback: true,
  },
  poweredByHeader: false,
  images: {
    remotePatterns: [
      new URL("https://avatars.githubusercontent.com/u/*?s=64"),
      new URL("https://lh3.googleusercontent.com/a/*"),
      new URL("https://lh3.googleusercontent.com/a-/*"),
    ],
  },
  async headers() { return [{source: authMapAsset.url,headers:[{key:"Cache-Control",value:"public, max-age=31536000, immutable"}]},{source: "/authenticate/:path*",headers:[{key:"Accept-CH",value:"Sec-CH-UA-Model, Sec-CH-UA-Platform, Sec-CH-UA-Platform-Version"}]}]; },
  turbopack: {
    rules: {
      "globals.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
