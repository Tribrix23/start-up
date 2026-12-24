import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.POLLYBASE_CONTAINER === '1' ? {output:'standalone' as const} : {}),
  experimental: {
    agentFeedback: true,
  },
  poweredByHeader: false,
  async headers() { return [{source: "/authenticate/:path*",headers:[{key:"Accept-CH",value:"Sec-CH-UA-Model, Sec-CH-UA-Platform, Sec-CH-UA-Platform-Version"}]}]; },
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
