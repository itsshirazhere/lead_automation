import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const webDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  // Vite's root defaults to process.cwd(), not the config file's directory —
  // must be set explicitly since this project runs Vite from the repo root
  // (single-package structure, D1) rather than from src/web itself.
  root: webDir,
  plugins: [react()],
  build: {
    outDir: path.resolve(webDir, "dist"),
  },
  server: {
    port: 5173,
    proxy: {
      // Same-origin from the browser's perspective — avoids needing CORS on the
      // Fastify server (D9's local web app talks to its own backend only).
      "/trpc": "http://127.0.0.1:4000",
    },
  },
});
