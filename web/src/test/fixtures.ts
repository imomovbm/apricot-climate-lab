import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/** Reads a committed result artifact (results/v1/web) so tests use the real pipeline output. */
export function artifact<T>(name: string): T {
  const path = resolve(process.cwd(), "..", "results", "v1", "web", name);
  return JSON.parse(readFileSync(path, "utf-8")) as T;
}
