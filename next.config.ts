import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page is behind auth and reads the session cookie, so there is nothing to prerender:
  // Cache Components / PPR are left off.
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
