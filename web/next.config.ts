import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // "Tuition" became Safe Pay (tuition is one of its purposes). Old links keep working, query included.
  async redirects() {
    return [{ source: "/tuition", destination: "/safe-pay?purpose=tuition", permanent: false }];
  },
  partialPrefetching: true,
  turbopack: {
    // Pin the workspace root to this folder (avoids picking up stray lockfiles higher up).
    root: path.join(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
