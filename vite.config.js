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

const buildingRoutesProxy = { '/api/buildings': 'http://127.0.0.1:8768' };

export default defineConfig({
  plugins: [react(), activeCityPublicAssets()],
  base: process.env.GITHUB_ACTIONS ? "/project-20263-team-17/" : "/",
  server: {proxy: buildingRoutesProxy},
  preview: {proxy: buildingRoutesProxy},
  build: { chunkSizeWarningLimit: 1800, copyPublicDir: false },
});
