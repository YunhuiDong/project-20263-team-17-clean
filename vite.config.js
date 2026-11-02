import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: process.env.GITHUB_ACTIONS ? "/project-20263-team-17/" : "/",
  build: { chunkSizeWarningLimit: 1800 },
});
