import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  transpilePackages: [
    "@agniparikshe/ui",
    "@agniparikshe/core",
    "@agniparikshe/sandbox",
    "@agniparikshe/attack",
  ],
  // The core scanner imports the TypeScript compiler; keep it out of the bundle.
  serverExternalPackages: ["typescript"],
  cacheComponents: true,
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
