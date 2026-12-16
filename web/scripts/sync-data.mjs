// Copy the pipeline's web artifacts (results/v1/web) into public/data/v1 for dev and build.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, "..", "..", "results", "v1", "web");
const dest = join(here, "..", "public", "data", "v1");

if (!existsSync(src)) {
  console.error(`missing ${src}: run \`uv run python -m lab.export.web\` first`);
  process.exit(1);
}
rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });
cpSync(src, dest, { recursive: true });
console.log(`copied ${src} -> ${dest}`);
