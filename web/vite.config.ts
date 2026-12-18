/// <reference types="vitest/config" />
import { readFileSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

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

/**
 * For hosts that cannot send response headers (GitHub Pages): the same Content-Security-Policy
 * and Referrer-Policy as meta tags, placed first in <head> so they cover every script and style.
 * frame-ancestors is left out because browsers ignore it in a meta tag and log a warning.
 * Turned on with VITE_META_CSP=1; other hosts send the real headers.
 */
function metaSecurityPolicy(): Plugin {
  return {
    name: "acl-meta-security-policy",
    apply: "build",
    transformIndexHtml() {
      const headers = productionHeaders();
      const csp = headers["Content-Security-Policy"]!.split(";")
        .map((directive) => directive.trim())
        .filter((directive) => directive && !directive.startsWith("frame-ancestors"))
        .join("; ");
      return [
        {
          tag: "meta",
          attrs: { "http-equiv": "Content-Security-Policy", content: csp },
          injectTo: "head-prepend",
        },
        {
          tag: "meta",
          attrs: { name: "referrer", content: headers["Referrer-Policy"]! },
          injectTo: "head-prepend",
        },
      ];
    },
  };
}

// Static-first build (ADR 0008): every number comes from JSON artifacts in public/artifacts,
// so `dist/` can be served by any static host. VITE_BASE sets a sub-path if needed.
export default defineConfig(({ isPreview }) => ({
  base: process.env.VITE_BASE ?? "/",
  plugins: [
    react(),
    tailwindcss(),
    ...(process.env.VITE_META_CSP === "1" ? [metaSecurityPolicy()] : []),
  ],
  build: {
    target: "es2022",
    sourcemap: false,
    // three.js (the 3D views) is about 610 kB minified; it loads only on pages with a 3D view.
    chunkSizeWarningLimit: 650,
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
            // The 3D engine: one cacheable chunk, fetched only when a 3D view is on screen.
            { name: "three", test: /node_modules[\\/]three[\\/]/ },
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
