import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { contrast } from "./contrast";

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(resolve(here, "../styles/tokens.css"), "utf8");

function theme(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  const block = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6});/gi)) out[m[1]!] = m[2]!;
  return out;
}

describe.each([
  ["light", theme('[data-theme="light"]')],
  ["dark", theme('[data-theme="dark"]')],
])("%s theme tokens", (_name, t) => {
  const surfaces = ["bg", "surface", "subtle"];

  it.each(["text-1", "text-2", "text-3", "accent"])(
    "%s reaches AA (4.5:1) on every surface",
    (k) => {
      for (const s of surfaces) expect(contrast(t[k]!, t[s]!)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it("border-strong reaches 3:1 for component boundaries", () => {
    for (const s of surfaces)
      expect(contrast(t["border-strong"]!, t[s]!)).toBeGreaterThanOrEqual(3);
  });

  it("text on the accent fill reaches AA", () => {
    expect(contrast(t["on-accent"]!, t["accent"]!)).toBeGreaterThanOrEqual(4.5);
  });
});
