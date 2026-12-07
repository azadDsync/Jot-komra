import type { NextConfig } from "next";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const nextConfig: NextConfig = {
  output: "export",
  images: {
    unoptimized: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
      "subset-worker.chunk.js": {
        loaders: [require.resolve("./scripts/excalidraw-subset-worker-loader.cjs")],
        as: "*.js",
      },
    },
  },
};

export default nextConfig;
