/// <reference types="vitest/config" />
import { readFileSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/**
 * The deployed site's security headers (deploy/nginx/security-headers.conf), so `vite preview`
 * and the end-to-end tests run under the production Content-Security-Policy.
 */
function productionHeaders(): Record<string, string> {
  const conf = readFileSync(
    new URL("../deploy/nginx/security-headers.conf", import.meta.url),
    "utf8",
  );
  const headers = [...conf.matchAll(/^add_header\s+([\w-]+)\s+"([^"]*)"\s+always;$/gm)];
  return Object.fromEntries(headers.map(([, name, value]) => [name!, value!]));
}

// Static-first build (ADR 0008): every number comes from JSON artifacts in public/artifacts,
// so `dist/` can be served by any static host. VITE_BASE sets a sub-path if needed.
export default defineConfig(({ isPreview }) => ({
  base: process.env.VITE_BASE ?? "/",
  plugins: [react(), tailwindcss()],
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      output: {
        // The framework changes far less often than the app, so it gets its own chunk that
        // returning visitors keep in cache across deploys.
        codeSplitting: {
          groups: [
            {
              name: "framework",
              test: /node_modules[\\/](react|react-dom|scheduler|react-router|i18next|react-i18next|@tanstack)[\\/]/,
            },
          ],
        },
      },
    },
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true, headers: isPreview ? productionHeaders() : {} },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["src/test/setup.ts"],
    css: false,
  },
}));
