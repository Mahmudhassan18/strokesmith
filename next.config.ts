import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Everything runs in the browser, so the build is a plain static site (`out/`).
  output: "export",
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
