import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs/promises";
import path from "node:path";
import { DEFAULT_CITY_ID } from "./src/lib/cityConfig.js";

// Ship the active NYC dataset alongside the public assets.
function activeCityPublicAssets() {
  let config;
  return {
    name: "active-city-public-assets",
    apply: "build",
    configResolved(value) { config = value; },
    async closeBundle() {
      const publicRoot = config.publicDir;
      const outputRoot = path.resolve(config.root, config.build.outDir);
      await fs.cp(publicRoot, outputRoot, {
        recursive: true,
        filter(source) {
          const parts = path.relative(publicRoot, source).split(path.sep);
          return parts[0] !== "data" || parts.length === 1 || parts[1] === DEFAULT_CITY_ID;
        },
      });
    },
  };
}

const repositoryName = process.env.GITHUB_REPOSITORY?.split('/').pop() || 'project-20263-team-17';

export default defineConfig({
  plugins: [react(), activeCityPublicAssets()],
  base: process.env.GITHUB_ACTIONS ? `/${repositoryName}/` : "/",
  build: { chunkSizeWarningLimit: 1800, copyPublicDir: false },
});
