import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Everything runs in the browser, so the build is a plain static site (`out/`).
  output: "export",
  // Keep `next dev` from writing an AGENTS.md file into the project.
  agentRules: false,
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
