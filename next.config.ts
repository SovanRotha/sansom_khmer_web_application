import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  // The language of each copy of the welcome page, for search engines that read it from the response.
  async headers() {
    return [
      { source: "/", headers: [{ key: "Content-Language", value: "en" }] },
      { source: "/km", headers: [{ key: "Content-Language", value: "km" }] },
    ];
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
