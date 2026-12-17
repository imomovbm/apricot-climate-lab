// Copy the pipeline's web artifacts (results/v1/web) into public/artifacts/v1 for dev and build.
// The folder is not called "data": the Data explorer route is /data, and a folder of the same
// name makes static servers answer that route with a directory instead of the app (ADR 0017).
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, "..", "..", "results", "v1", "web");
const dest = join(here, "..", "public", "artifacts", "v1");
// Remove the folder older checkouts synced to, so it cannot shadow the /data route.
rmSync(join(here, "..", "public", "data"), { recursive: true, force: true });

if (!existsSync(src)) {
  console.error(`missing ${src}: run \`uv run python -m lab.export.web\` first`);
  process.exit(1);
}
rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });
cpSync(src, dest, { recursive: true });
console.log(`copied ${src} -> ${dest}`);
