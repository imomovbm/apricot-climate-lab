// Size budget for the production build (run after `npm run build`). Sizes are gzip level 6,
// close to what a web server sends. The build fails CI when a budget is exceeded, so a
// heavy dependency cannot slip into the first load unnoticed.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const dist = join(dirname(fileURLToPath(import.meta.url)), "..", "dist");
const assets = join(dist, "assets");

/** Budgets in kB (gzip). Current sizes are printed next to them. */
const BUDGET = {
  initialJs: 185, // entry chunk + everything it preloads (framework, app shell)
  initialCss: 22,
  locale: 40, // one language file, fetched on demand
  lazyChunk: 95, // largest page chunk (method pages carry KaTeX)
  three: 160, // the 3D engine (three.js), fetched only by pages with a 3D view (ADR 0018)
};

const gz = (file) => gzipSync(readFileSync(file), { level: 6 }).length / 1024;
const html = readFileSync(join(dist, "index.html"), "utf8");
const base = process.env.VITE_BASE ?? "/";
const refs = (pattern) =>
  [...html.matchAll(pattern)]
    .map((m) => m[1])
    .filter((href) => href.startsWith(`${base}assets/`))
    .map((href) => join(dist, href.slice(base.length)));

const initialJs = [
  ...refs(/<script type="module"[^>]*src="([^"]+)"/g),
  ...refs(/<link rel="modulepreload"[^>]*href="([^"]+)"/g),
];
const initialCss = refs(/<link rel="stylesheet"[^>]*href="([^"]+)"/g);
const files = readdirSync(assets);
const locales = files.filter((f) => /^(uz|en|ru)-[\w-]+\.js$/.test(f));
const three = files.filter((f) => /^three-[\w-]+\.js$/.test(f));
const lazy = files.filter(
  (f) =>
    f.endsWith(".js") &&
    !locales.includes(f) &&
    !three.includes(f) &&
    !initialJs.includes(join(assets, f)),
);

if (initialJs.length === 0 || !locales.some((f) => f.startsWith("uz-")) || three.length !== 1) {
  console.error("size budget: could not find the entry chunk, the Uzbek locale or the 3D chunk");
  process.exit(1);
}
if (initialJs.includes(join(assets, three[0]))) {
  console.error("size budget: the 3D chunk is part of the first load; it must stay lazy");
  process.exit(1);
}

const largest = (list) =>
  list.map((f) => ({ f, kb: gz(join(assets, f)) })).sort((a, b) => b.kb - a.kb)[0];
const sum = (list) => list.reduce((total, file) => total + gz(file), 0);
const biggestLocale = largest(locales);
const biggestLazy = largest(lazy);

const count = (list) => `${list.length} file${list.length === 1 ? "" : "s"}`;
const rows = [
  ["initial JavaScript", sum(initialJs), BUDGET.initialJs, count(initialJs)],
  ["initial CSS", sum(initialCss), BUDGET.initialCss, count(initialCss)],
  ["largest locale", biggestLocale.kb, BUDGET.locale, biggestLocale.f],
  ["largest page chunk", biggestLazy.kb, BUDGET.lazyChunk, biggestLazy.f],
  ["3D engine", gz(join(assets, three[0])), BUDGET.three, three[0]],
];

let failed = false;
for (const [name, kb, budget, note] of rows) {
  const ok = kb <= budget;
  failed ||= !ok;
  console.log(
    `${ok ? "ok  " : "OVER"} ${name.padEnd(20)} ${kb.toFixed(1).padStart(6)} kB / ${budget} kB  (${note})`,
  );
}
process.exit(failed ? 1 : 0);
